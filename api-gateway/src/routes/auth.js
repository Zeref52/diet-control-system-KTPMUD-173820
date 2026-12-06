
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { pool } = require('../db/database');
const { writeAuditLog } = require('../utils/audit');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: {
                    message: 'Email và mật khẩu là bắt buộc',
                    code: 'MISSING_FIELDS'
                }
            });
        }

        if (
            typeof email !== 'string' ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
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

        const normalizedEmail = email.trim().toLowerCase();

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

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users (email, password_hash)
             VALUES ($1, $2)
             RETURNING user_id AS "userId", email, role`,
            [normalizedEmail, passwordHash]
        );

        await writeAuditLog({
           userId: result.rows[0].userId,
           actionType: 'REGISTER',
           entityType: 'user',
           entityId: result.rows[0].userId,
           status: 'success'
        });

        return res.status(201).json({
            message: 'Đăng ký thành công',
            user: result.rows[0]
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
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: {
                    message: 'Email và mật khẩu là bắt buộc',
                    code: 'MISSING_FIELDS'
                }
            });
        }

        const jwtSecret = process.env.JWT_SECRET;

        if (!jwtSecret) {
            return res.status(500).json({
                error: {
                    message: 'Server chưa cấu hình JWT_SECRET',
                    code: 'SERVER_CONFIG_ERROR'
                }
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const result = await pool.query(
            `SELECT
                user_id AS "userId",
                email,
                password_hash AS "passwordHash",
                role
             FROM users
             WHERE email = $1`,
            [normalizedEmail]
        );

        if (result.rows.length === 0) {
            await writeAuditLog({
                actionType: 'LOGIN',
                entityType: 'user',
                status: 'failure'
            });
            return res.status(401).json({
                error: {
                    message: 'Email hoặc mật khẩu không chính xác',
                    code: 'INVALID_CREDENTIALS'
                }
            });
        }

        const user = result.rows[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!passwordMatch) {
            await writeAuditLog({
                userId: user.userId,
                actionType: 'LOGIN',
                entityType: 'user',
                entityId: user.userId,
                status: 'failure'
            });
            return res.status(401).json({
                error: {
                    message: 'Email hoặc mật khẩu không chính xác',
                    code: 'INVALID_CREDENTIALS'
                }
            });
        }

        const token = jwt.sign(
            {
                userId: user.userId,
                email: user.email,
                role: user.role
            },
            jwtSecret,
            { expiresIn: '1h' }
        );

        await writeAuditLog({
            userId: user.userId,
            actionType: 'LOGIN',
            entityType: 'user',
            entityId: user.userId,
            status: 'success'
        });

        return res.status(200).json({
            message: 'Đăng nhập thành công',
            token,
            tokenType: 'Bearer',
            expiresIn: 3600,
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
                message: 'Lỗi khi đăng nhập',
                code: 'INTERNAL_SERVER_ERROR'
            }
        });
    }
});

module.exports = router;
