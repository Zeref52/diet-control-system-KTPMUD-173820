'use strict';

const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { pool } = require('../db/database');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();

const EMAIL_REGEX = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
// 10 vòng: đủ an toàn (OWASP khuyến nghị tối thiểu 10) và nhanh hơn khoảng 3 lần so với 12 trên máy chủ serverless
const SALT_ROUNDS = 10;

// Chuẩn hóa và kiểm tra email
function normalizeEmail(email) {
    if (typeof email !== 'string') return null;

    const normalized = email.trim().toLowerCase();

    if (!EMAIL_REGEX.test(normalized)) return null;

    return normalized;
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const cleanName = (value) => (typeof value === 'string' ? value.trim().slice(0, 100) || null : null);
        const firstName = cleanName(req.body?.firstName);
        const lastName = cleanName(req.body?.lastName);

        const normalizedEmail = normalizeEmail(email);

        if (!normalizedEmail) {
            return res.status(400).json({
                error: {
                    message: 'Email không hợp lệ',
                    code: 'INVALID_EMAIL'
                }
            });
        }

        if (typeof password !== 'string' || password.length < 8) {
            return res.status(400).json({
                error: {
                    message: 'Mật khẩu phải có ít nhất 8 ký tự',
                    code: 'WEAK_PASSWORD'
                }
            });
        }

        // Kiểm tra email đã tồn tại
        const existingUser = await pool.query(
            'SELECT user_id FROM users WHERE email = $1',
            [normalizedEmail]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                error: {
                    message: 'Email đã được đăng ký',
                    code: 'EMAIL_ALREADY_EXISTS'
                }
            });
        }

        // Mã hóa mật khẩu
        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

        // Tạo tài khoản
        const result = await pool.query(
            `INSERT INTO users (email, password_hash, first_name, last_name)
             VALUES ($1, $2, $3, $4)
             RETURNING
                user_id AS "userId",
                email,
                role`,
            [normalizedEmail, passwordHash, firstName, lastName]
        );

        const user = result.rows[0];

        return res.status(201).json({
            message: 'Đăng ký thành công',
            user: {
                userId: user.userId,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error('[Register Error]', error);

        if (error.code === '23505') {
            return res.status(409).json({
                error: {
                    message: 'Email đã được đăng ký',
                    code: 'EMAIL_ALREADY_EXISTS'
                }
            });
        }

        return res.status(500).json({
            error: {
                message: 'Lỗi khi đăng ký tài khoản',
                code: 'INTERNAL_SERVER_ERROR'
            }
        });
    }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body || {};

        const normalizedEmail = normalizeEmail(email);

        if (!normalizedEmail || typeof password !== 'string' || !password) {
            return res.status(400).json({
                error: {
                    message: 'Email hoặc mật khẩu không hợp lệ',
                    code: 'INVALID_INPUT'
                }
            });
        }

        const jwtSecret = process.env.JWT_SECRET;

        if (!jwtSecret) {
            console.error('[Login Error] JWT_SECRET is missing');

            return res.status(500).json({
                error: {
                    message: 'Server chưa cấu hình JWT_SECRET',
                    code: 'SERVER_CONFIG_ERROR'
                }
            });
        }

        // Tìm tài khoản
        const result = await pool.query(
            `SELECT
                user_id AS "userId",
                email,
                password_hash AS "passwordHash",
                role,
                token_version AS "tokenVersion"
             FROM users
             WHERE email = $1`,
            [normalizedEmail]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: {
                    message: 'Email hoặc mật khẩu không chính xác',
                    code: 'INVALID_CREDENTIALS'
                }
            });
        }

        const user = result.rows[0];

        // Kiểm tra mật khẩu
        const passwordMatch = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                error: {
                    message: 'Email hoặc mật khẩu không chính xác',
                    code: 'INVALID_CREDENTIALS'
                }
            });
        }

        // Tạo JWT: chọn "Ghi nhớ đăng nhập" thì giữ phiên 7 ngày
        const expiresIn = req.body?.remember === true
            ? (process.env.JWT_REMEMBER_EXPIRES_IN || '7d')
            : (process.env.JWT_EXPIRES_IN || '24h');
        const token = jwt.sign(
            {
                userId: user.userId,
                email: user.email,
                role: user.role,
                tokenVersion: user.tokenVersion
            },
            jwtSecret,
            { expiresIn }
        );

        return res.status(200).json({
            message: 'Đăng nhập thành công',
            token,
            tokenType: 'Bearer',
            expiresIn,
            user: {
                userId: user.userId,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error('[Login Error]', error);

        return res.status(500).json({
            error: {
                message: 'Lỗi khi đăng nhập tài khoản',
                code: 'INTERNAL_SERVER_ERROR'
            }
        });
    }
});



// POST /api/auth/change-password
router.post('/change-password', authMiddleware, async (req, res) => {
    try {
        const { currentPassword, newPassword, confirmPassword } = req.body || {};

        if (
            typeof currentPassword !== 'string' ||
            !currentPassword ||
            typeof newPassword !== 'string' ||
            newPassword.length < 8
        ) {
            return res.status(400).json({
                error: {
                    message: 'Mật khẩu mới phải có ít nhất 8 ký tự',
                    code: 'INVALID_PASSWORD'
                }
            });
        }

        if (confirmPassword !== undefined && newPassword !== confirmPassword) {
            return res.status(400).json({
                error: {
                    message: 'Mật khẩu xác nhận không khớp',
                    code: 'PASSWORD_MISMATCH'
                }
            });
        }

        if (currentPassword === newPassword) {
            return res.status(400).json({
                error: {
                    message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
                    code: 'SAME_PASSWORD'
                }
            });
        }

        const result = await pool.query(
            'SELECT password_hash FROM users WHERE user_id = $1',
            [req.user.userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: { message: 'Không tìm thấy tài khoản', code: 'USER_NOT_FOUND' }
            });
        }

        const matched = await bcrypt.compare(
            currentPassword,
            result.rows[0].password_hash
        );

        if (!matched) {
            return res.status(401).json({
                error: {
                    message: 'Mật khẩu hiện tại không chính xác',
                    code: 'INVALID_CURRENT_PASSWORD'
                }
            });
        }

        const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

        await pool.query(
            `UPDATE users
             SET password_hash = $1,
                 token_version = token_version + 1
             WHERE user_id = $2`,
            [passwordHash, req.user.userId]
        );

        return res.json({
            message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.'
        });
    } catch (error) {
        console.error('[Change Password Error]', error);
        return res.status(500).json({
            error: { message: 'Không thể đổi mật khẩu', code: 'INTERNAL_SERVER_ERROR' }
        });
    }
});

// POST /api/auth/logout-all
router.post('/logout-all', authMiddleware, async (req, res) => {
    try {
        const result = await pool.query(
            `UPDATE users
             SET token_version = token_version + 1
             WHERE user_id = $1
             RETURNING user_id`,
            [req.user.userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: { message: 'Không tìm thấy tài khoản', code: 'USER_NOT_FOUND' }
            });
        }

        return res.json({
            message: 'Đã đăng xuất tất cả thiết bị'
        });
    } catch (error) {
        console.error('[Logout All Error]', error);
        return res.status(500).json({
            error: { message: 'Không thể đăng xuất tất cả thiết bị', code: 'INTERNAL_SERVER_ERROR' }
        });
    }
});

// DELETE /api/auth/delete-account
router.delete('/delete-account', authMiddleware, async (req, res) => {
    try {
        const { password } = req.body || {};

        if (typeof password !== 'string' || !password) {
            return res.status(400).json({
                error: { message: 'Vui lòng nhập mật khẩu', code: 'PASSWORD_REQUIRED' }
            });
        }

        const result = await pool.query(
            'SELECT password_hash FROM users WHERE user_id = $1',
            [req.user.userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: { message: 'Không tìm thấy tài khoản', code: 'USER_NOT_FOUND' }
            });
        }

        const matched = await bcrypt.compare(
            password,
            result.rows[0].password_hash
        );

        if (!matched) {
            return res.status(401).json({
                error: {
                    message: 'Mật khẩu không chính xác',
                    code: 'INVALID_CURRENT_PASSWORD'
                }
            });
        }

        await pool.query(
            'DELETE FROM users WHERE user_id = $1',
            [req.user.userId]
        );

        return res.json({ message: 'Tài khoản đã được xóa' });
    } catch (error) {
        console.error('[Delete Account Error]', error);
        return res.status(500).json({
            error: { message: 'Không thể xóa tài khoản', code: 'INTERNAL_SERVER_ERROR' }
        });
    }
});


module.exports = router;