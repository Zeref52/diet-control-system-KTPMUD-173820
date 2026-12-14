'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const authMiddleware = require('./middleware/auth.middleware');
const { ensureDatabase } = require('./db/migrate');
const { writeAuditLog } = require('./utils/audit');

const app = express();

// Chạy sau proxy (Vercel / Render / Codespaces): lấy IP thật từ X-Forwarded-For
app.set('trust proxy', 1);

const PORT = process.env.PORT || 3000;
const isTest = process.env.NODE_ENV === 'test';

// ---------------------------------------------------------
// Bảo mật
// ---------------------------------------------------------
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// CORS: chỉ cho phép các địa chỉ trong ALLOWED_ORIGINS (cách nhau dấu phẩy),
// localhost khi phát triển, và các bản preview *.vercel.app của dự án.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true); // cùng domain, curl, app di động
    if (allowedOrigins.includes(origin)) return callback(null, true);
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return callback(null, true);
    if (/^https:\/\/[a-z0-9-]+\.app\.github\.dev$/.test(origin)) return callback(null, true);
    if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) return callback(null, true);
    return callback(null, false);
  },
  credentials: false
}));

app.use(express.json({ limit: '4mb' }));

// JSON sai cú pháp -> 400 thay vì 500
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Dữ liệu gửi lên không đúng định dạng JSON', code: 'INVALID_JSON' } });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: { message: 'Dữ liệu gửi lên quá lớn', code: 'PAYLOAD_TOO_LARGE' } });
  }
  return next(err);
});

// ---------------------------------------------------------
// Giới hạn truy cập
// ---------------------------------------------------------
function limiterMessage(text) {
  return (req, res) => res.status(429).json({ error: { message: text, code: 'TOO_MANY_REQUESTS' } });
}

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX || 1000),
  standardHeaders: true,
  legacyHeaders: false,
  handler: limiterMessage('Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.')
});

// Chống dò mật khẩu: 10 lần đăng nhập SAI / 15 phút cho mỗi IP + email
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.LOGIN_LIMIT_MAX || 10),
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${req.ip}|${String(req.body?.email || '').trim().toLowerCase()}`,
  handler: limiterMessage('Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.')
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.REGISTER_LIMIT_MAX || 20),
  standardHeaders: true,
  legacyHeaders: false,
  handler: limiterMessage('Bạn tạo quá nhiều tài khoản. Vui lòng thử lại sau.')
});

if (!isTest) {
  app.use('/api', generalLimiter);
  app.use('/api/auth/login', loginLimiter);
  app.use('/api/auth/register', registerLimiter);
}

// ---------------------------------------------------------
// Audit log cho các thao tác tài khoản
// ---------------------------------------------------------
const AUDITED = {
  '/api/auth/login': 'login',
  '/api/auth/register': 'register',
  '/api/auth/change-password': 'change_password',
  '/api/auth/logout-all': 'logout_all',
  '/api/auth/delete-account': 'delete_account',
  '/api/health/plan': 'update_plan'
};

app.use((req, res, next) => {
  const action = AUDITED[req.path];
  if (!action) return next();

  let bodyUserId = null;
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    bodyUserId = body?.user?.userId || body?.userId || null;
    return originalJson(body);
  };

  res.on('finish', () => {
    const userId = req.user?.userId || bodyUserId;
    writeAuditLog({
      userId: action === 'delete_account' ? null : userId,
      actionType: action,
      entityType: 'user',
      entityId: action === 'delete_account' ? null : userId,
      status: res.statusCode < 400 ? 'success' : 'failure'
    });
  });
  return next();
});

// ---------------------------------------------------------
// Health check (không cần CSDL)
// ---------------------------------------------------------
app.get(['/health', '/api/health-check'], (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'diet-control-api-gateway'
  });
});

// Đảm bảo CSDL đã có bảng + dữ liệu trước khi xử lý API
app.use('/api', async (req, res, next) => {
  try {
    await ensureDatabase();
    next();
  } catch (error) {
    console.error('[DB INIT ERROR]', error.message);
    res.status(503).json({ error: { message: 'Máy chủ đang khởi động hoặc không kết nối được CSDL. Vui lòng thử lại.', code: 'DB_UNAVAILABLE' } });
  }
});

// Đánh thức hàm + CSDL (trang web gọi ngay khi mở, trước khi người dùng thao tác)
app.get('/api/warmup', async (req, res, next) => {
  try {
    await require('./db/database').pool.query('SELECT 1');
    res.set('Cache-Control', 'no-store').json({ status: 'ready' });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// API Routes
// ---------------------------------------------------------
app.use('/api/auth', require('./routes/auth'));
app.use('/api/foods', require('./routes/foods'));
app.use('/api/meals', require('./routes/meals'));
app.use('/api/diary', require('./routes/diary'));
app.use('/api/goals', require('./routes/goals'));
app.use('/api/health', require('./routes/health'));
app.use('/api/plans', require('./routes/plans'));
app.use('/api/recommendations', require('./routes/recommendations'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/profile', require('./routes/profiles'));

app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.status(200).json({ message: 'Xác thực thành công', user: req.user });
});

// 404
app.use((req, res) => {
  res.status(404).json({ error: { message: 'Không tìm thấy đường dẫn API', code: 'NOT_FOUND' } });
});

// Lỗi chung: không lộ chi tiết lỗi CSDL ra ngoài
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[API Error]', err.stack || err.message);

  // Lỗi kiểu dữ liệu / ràng buộc của PostgreSQL do đầu vào sai -> 400
  if (err && ['22P02', '22007', '22008', '22003', '23514', '23502'].includes(err.code)) {
    return res.status(400).json({ error: { message: 'Dữ liệu không hợp lệ', code: 'INVALID_INPUT' } });
  }
  if (err && err.code === '23505') {
    return res.status(409).json({ error: { message: 'Dữ liệu đã tồn tại', code: 'DUPLICATE' } });
  }

  const status = err.status && err.status < 500 ? err.status : 500;
  return res.status(status).json({
    error: {
      message: status === 500 ? 'Lỗi máy chủ, vui lòng thử lại' : err.message,
      code: status === 500 ? 'INTERNAL_ERROR' : (err.code || 'ERROR')
    }
  });
});

if (require.main === module) {
  ensureDatabase()
    .then(() => console.log('[DB] Sẵn sàng'))
    .catch((e) => console.error('[DB] Chưa khởi tạo được:', e.message));
  app.listen(PORT, () => {
    console.log(`API Gateway đang chạy tại http://localhost:${PORT}`);
  });
}

module.exports = app;
