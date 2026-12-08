const jwt = require('jsonwebtoken');
const { pool } = require('../db/database');

async function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            error: {
                message: 'Bạn cần đăng nhập',
                code: 'UNAUTHORIZED'
            }
        });
    }

    const token = authHeader.split(' ')[1];
    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
        return res.status(500).json({
            error: {
                message: 'Server chưa cấu hình JWT_SECRET',
                code: 'SERVER_CONFIG_ERROR'
            }
        });
    }

    try {
        const decoded = jwt.verify(token, jwtSecret);

        const result = await pool.query(
            `SELECT token_version AS "tokenVersion"
             FROM users
             WHERE user_id = $1`,
            [decoded.userId]
        );

        if (
            result.rows.length === 0 ||
            decoded.tokenVersion !== result.rows[0].tokenVersion
        ) {
            return res.status(401).json({
                error: {
                    message: 'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.',
                    code: 'SESSION_REVOKED'
                }
            });
        }

        req.user = decoded;
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
            return res.status(401).json({
                error: {
                    message: 'Token không hợp lệ hoặc đã hết hạn',
                    code: 'INVALID_TOKEN'
                }
            });
        }

        console.error('[Auth Middleware Error]', error);
        return res.status(500).json({
            error: {
                message: 'Lỗi xác thực tài khoản',
                code: 'AUTH_ERROR'
            }
        });
    }
}

module.exports = authMiddleware;

