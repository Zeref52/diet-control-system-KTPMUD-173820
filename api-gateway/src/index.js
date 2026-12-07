require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const authMiddleware = require('./middleware/auth.middleware');
const app = express();
const PORT = process.env.PORT || 3000;
const profileRoutes = require('./routes/profiles');

// Middleware
app.use(helmet());

// Chỉ cho phép các frontend được cấu hình trong CORS_ORIGIN
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

// Rate limit riêng cho đăng nhập
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.',
      code: 'LOGIN_RATE_LIMIT'
    }
  }
});

// Rate limit chung cho toàn bộ API
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,

  // Không áp dụng giới hạn chung cho endpoint đăng nhập
  skip: (req) =>
    req.path === '/health' ||
    (
      req.method === 'POST' &&
      req.path === '/api/auth/login'
    )
});

// Áp dụng limiter
app.post('/api/auth/login', loginLimiter);
app.use(globalLimiter);

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/foods', require('./routes/foods'));
app.use('/api/meals', require('./routes/meals'));
app.use('/api/goals', require('./routes/goals'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/profiles', profileRoutes);

app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.status(200).json({
    message: 'Xác thực thành công',
    user: req.user
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'diet-control-api-gateway'
  });
});

// Error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    error: {
      message: err.message || 'Internal Server Error',
      code: err.code || 'INTERNAL_ERROR'
    }
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: {
      message: 'Endpoint not found',
      code: 'NOT_FOUND'
    }
  });
});

// Chỉ mở cổng khi chạy trực tiếp (npm start); khi chạy test thì không mở cổng
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`API Gateway đang chạy tại http://localhost:${PORT}`);
  });
}

module.exports = app;
