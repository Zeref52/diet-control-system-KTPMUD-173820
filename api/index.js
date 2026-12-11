// Điểm vào cho Vercel: chạy toàn bộ API Express như một Serverless Function.
// Mọi request /api/* được chuyển về đây (xem vercel.json).
module.exports = require('../api-gateway/src/index.js');
