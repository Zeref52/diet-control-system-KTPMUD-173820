
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');

router.use(authMiddleware);

// GET /api/profile - Lấy hồ sơ sức khỏe
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT age, gender, height, weight,
              activity_level, medical_conditions, allergies,
              updated_at
       FROM profiles
       WHERE user_id = $1`,
      [req.user.userId]
    );

    return res.json({
      profile: result.rows[0] || null
    });
  } catch (error) {
    console.error('Get profile error:', error);
    return res.status(500).json({
      error: { message: 'Không thể lấy hồ sơ sức khỏe' }
    });
  }
});

// POST /api/profile - Tạo hoặc cập nhật hồ sơ
router.post('/', async (req, res) => {
  try {
    const {
      age,
      gender,
      height,
      weight,
      activityLevel,
      medicalConditions = [],
      allergies = []
    } = req.body;

    const validActivities = [
      'sedentary',
      'light',
      'moderate',
      'active',
      'very_active'
    ];

    // Chuyển chuỗi rỗng thành null
    const parsedAge = age === '' || age == null ? null : Number(age);
    const parsedHeight = height === '' || height == null ? null : Number(height);
    const parsedWeight = weight === '' || weight == null ? null : Number(weight);
    const parsedGender = gender || null;
    const parsedActivity = activityLevel || null;

    // Kiểm tra tuổi nếu có nhập
    if (
      parsedAge !== null &&
      (!Number.isInteger(parsedAge) || parsedAge <= 0 || parsedAge >= 120)
    ) {
      return res.status(400).json({
        error: { message: 'Tuổi không hợp lệ' }
      });
    }

    // Kiểm tra giới tính nếu có nhập
    if (
      parsedGender !== null &&
      !['male', 'female', 'other'].includes(parsedGender)
    ) {
      return res.status(400).json({
        error: { message: 'Giới tính không hợp lệ' }
      });
    }

    // Kiểm tra chiều cao và cân nặng nếu có nhập
    if (
      (parsedHeight !== null &&
        (!Number.isFinite(parsedHeight) || parsedHeight <= 0)) ||
      (parsedWeight !== null &&
        (!Number.isFinite(parsedWeight) || parsedWeight <= 0))
    ) {
      return res.status(400).json({
        error: { message: 'Chiều cao hoặc cân nặng không hợp lệ' }
      });
    }

    // Kiểm tra mức độ vận động nếu có nhập
    if (
      parsedActivity !== null &&
      !validActivities.includes(parsedActivity)
    ) {
      return res.status(400).json({
        error: { message: 'Mức độ vận động không hợp lệ' }
      });
    }

    if (
      !Array.isArray(medicalConditions) ||
      !Array.isArray(allergies) ||
      !medicalConditions.every(item => typeof item === 'string') ||
      !allergies.every(item => typeof item === 'string')
    ) {
      return res.status(400).json({
        error: { message: 'Bệnh lý và dị ứng phải là danh sách văn bản' }
      });
    }

    const result = await pool.query(
      `INSERT INTO profiles (
         user_id, age, gender, height, weight,
         activity_level, medical_conditions, allergies, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET
         age = EXCLUDED.age,
         gender = EXCLUDED.gender,
         height = EXCLUDED.height,
         weight = EXCLUDED.weight,
         activity_level = EXCLUDED.activity_level,
         medical_conditions = EXCLUDED.medical_conditions,
         allergies = EXCLUDED.allergies,
         updated_at = NOW()
       RETURNING age, gender, height, weight,
                 activity_level, medical_conditions, allergies,
                 updated_at`,
      [
        req.user.userId,
        parsedAge,
        parsedGender,
        parsedHeight,
        parsedWeight,
        parsedActivity,
        medicalConditions,
        allergies
      ]
    );

    return res.json({
      message: 'Cập nhật hồ sơ sức khỏe thành công',
      profile: result.rows[0]
    });
  } catch (error) {
    console.error('Update profile error:', error);
    return res.status(500).json({
      error: { message: 'Không thể cập nhật hồ sơ sức khỏe' }
    });
  }
});

module.exports = router;
