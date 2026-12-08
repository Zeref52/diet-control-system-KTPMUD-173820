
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

        // Kiểm tra tài khoản còn tồn tại và phiên bản token
        const result = await pool.query(
            `SELECT user_id, token_version
             FROM users
             WHERE user_id = $1`,
            [decoded.userId]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: {
                    message: 'Tài khoản không còn tồn tại',
                    code: 'ACCOUNT_NOT_FOUND'
                }
            });
        }

        const currentVersion = result.rows[0].token_version ?? 0;
        const tokenVersion = decoded.tokenVersion ?? 0;

        if (currentVersion !== tokenVersion) {
            return res.status(401).json({
                error: {
                    message: 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.',
                    code: 'SESSION_REVOKED'
                }
            });
        }

        req.user = decoded;
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError' ||
            error.name === 'TokenExpiredError') {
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
