require('dotenv').config();
console.log('[JWT CHECK]', Boolean(process.env.JWT_SECRET));

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const authMiddleware = require('./middleware/auth.middleware');
const app = express();

// Tin cậy proxy của môi trường Codespaces
app.set('trust proxy', 1);

const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100
}));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/foods', require('./routes/foods'));
app.use('/api/meals', require('./routes/meals'));
app.use('/api/goals', require('./routes/goals'));
app.use('/api/plans', require('./routes/plans'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/profile', require('./routes/profile'));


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
