
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');
const { writeAuditLog } = require('../utils/audit');

router.use(authMiddleware);

// GET /api/profiles - Lấy hồ sơ của người dùng hiện tại
router.get('/', async (req, res) => {
    try {
        const userId = req.user.userId;

        const result = await pool.query(
            `SELECT
                profile_id,
                age,
                gender,
                height,
                weight,
                activity_level,
                medical_conditions,
                allergies,
                created_at,
                updated_at
             FROM profiles
             WHERE user_id = $1`,
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: {
                    message: 'Chưa có hồ sơ sức khỏe',
                    code: 'PROFILE_NOT_FOUND'
                }
            });
        }

        const profile = result.rows[0];

        return res.status(200).json({
            profile: {
                profileId: profile.profile_id,
                age: profile.age,
                gender: profile.gender,
                height: profile.height === null ? null : Number(profile.height),
                weight: profile.weight === null ? null : Number(profile.weight),
                activityLevel: profile.activity_level,
                medicalConditions: profile.medical_conditions,
                allergies: profile.allergies,
                createdAt: profile.created_at,
                updatedAt: profile.updated_at
            }
        });
    } catch (error) {
        console.error('Get profile error:', error);

        return res.status(500).json({
            error: {
                message: 'Không thể lấy hồ sơ sức khỏe',
                code: 'GET_PROFILE_ERROR'
            }
        });
    }
});

// POST /api/profiles - Tạo hồ sơ sức khỏe
router.post('/', async (req, res) => {
    try {
        const userId = req.user.userId;

        const {
            age,
            gender,
            height,
            weight,
            activityLevel,
            medicalConditions = [],
            allergies = []
        } = req.body;

        if (
            age === undefined ||
            gender === undefined ||
            height === undefined ||
            weight === undefined ||
            activityLevel === undefined
        ) {
            return res.status(400).json({
                error: {
                    message: 'Vui lòng cung cấp tuổi, giới tính, chiều cao, cân nặng và mức độ hoạt động',
                    code: 'MISSING_FIELDS'
                }
            });
        }

        if (
            !Number.isInteger(age) ||
            age <= 0 ||
            age >= 120 ||
            !['male', 'female', 'other'].includes(gender) ||
            !Number.isFinite(Number(height)) ||
            Number(height) <= 0 ||
            !Number.isFinite(Number(weight)) ||
            Number(weight) <= 0 ||
            !['sedentary', 'light', 'moderate', 'active', 'very_active'].includes(activityLevel) ||
            !Array.isArray(medicalConditions) ||
            !Array.isArray(allergies)
        ) {
            return res.status(400).json({
                error: {
                    message: 'Thông tin hồ sơ không hợp lệ',
                    code: 'INVALID_PROFILE_DATA'
                }
            });
        }

        const result = await pool.query(
            `INSERT INTO profiles (
                user_id,
                age,
                gender,
                height,
                weight,
                activity_level,
                medical_conditions,
                allergies,
                updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
            ON CONFLICT (user_id) DO NOTHING
            RETURNING profile_id`,
            [
                userId,
                age,
                gender,
                height,
                weight,
                activityLevel,
                medicalConditions,
                allergies
            ]
        );

        if (result.rows.length === 0) {
            return res.status(409).json({
                error: {
                    message: 'Hồ sơ sức khỏe đã tồn tại',
                    code: 'PROFILE_ALREADY_EXISTS'
                }
            });
        }

        await writeAuditLog({
            userId,
            actionType: 'CREATE_PROFILE',
            entityType: 'profile',
            entityId: result.rows[0].profile_id,
            status: 'success'
        });

        return res.status(201).json({
            message: 'Tạo hồ sơ sức khỏe thành công',
            profileId: result.rows[0].profile_id
        });
    } catch (error) {
        console.error('Create profile error:', error);

        return res.status(500).json({
            error: {
                message: 'Không thể tạo hồ sơ sức khỏe',
                code: 'CREATE_PROFILE_ERROR'
            }
        });
    }
});

// PUT /api/profiles - Cập nhật hồ sơ sức khỏe
router.put('/', async (req, res) => {
    try {
        const userId = req.user.userId;

        const {
            age,
            gender,
            height,
            weight,
            activityLevel,
            medicalConditions,
            allergies
        } = req.body;

        if (
            !Number.isInteger(age) ||
            age <= 0 ||
            age >= 120 ||
            !['male', 'female', 'other'].includes(gender) ||
            !Number.isFinite(Number(height)) ||
            Number(height) <= 0 ||
            !Number.isFinite(Number(weight)) ||
            Number(weight) <= 0 ||
            !['sedentary', 'light', 'moderate', 'active', 'very_active'].includes(activityLevel) ||
            !Array.isArray(medicalConditions) ||
            !Array.isArray(allergies)
        ) {
            return res.status(400).json({
                error: {
                    message: 'Thông tin hồ sơ không hợp lệ',
                    code: 'INVALID_PROFILE_DATA'
                }
            });
        }

        const result = await pool.query(
            `UPDATE profiles
             SET age = $1,
                 gender = $2,
                 height = $3,
                 weight = $4,
                 activity_level = $5,
                 medical_conditions = $6,
                 allergies = $7,
                 updated_at = NOW()
             WHERE user_id = $8
             RETURNING profile_id`,
            [
                age,
                gender,
                height,
                weight,
                activityLevel,
                medicalConditions,
                allergies,
                userId
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: {
                    message: 'Chưa có hồ sơ sức khỏe để cập nhật',
                    code: 'PROFILE_NOT_FOUND'
                }
            });
        }

        await writeAuditLog({
            userId,
            actionType: 'UPDATE_PROFILE',
            entityType: 'profile',
            entityId: result.rows[0].profile_id,
            status: 'success'
        });

        return res.status(200).json({
            message: 'Cập nhật hồ sơ sức khỏe thành công',
            profileId: result.rows[0].profile_id
        });
    } catch (error) {
        console.error('Update profile error:', error);

        return res.status(500).json({
            error: {
                message: 'Không thể cập nhật hồ sơ sức khỏe',
                code: 'UPDATE_PROFILE_ERROR'
            }
        });
    }
});

module.exports = router;
