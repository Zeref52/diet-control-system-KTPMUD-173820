
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');

router.use(authMiddleware);

// GET /api/profile
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         u.first_name,
         u.last_name,
         u.email,
         u.phone,
         u.bio,
         u.role,
         p.age,
         p.gender,
         p.height,
         p.weight,
         p.activity_level,
         p.medical_conditions,
         p.allergies,
         p.updated_at
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.user_id
       WHERE u.user_id = $1`,
      [req.user.userId]
    );

    return res.json({
      profile: result.rows[0] || null
    });
  } catch (error) {
    console.error('Get profile error:', error);
    return res.status(500).json({
      error: { message: 'Không thể lấy hồ sơ cá nhân' }
    });
  }
});

// POST /api/profile
router.post('/', async (req, res) => {
  const {
    firstName,
    lastName,
    email,
    phone,
    bio,
    age,
    gender,
    height,
    weight,
    activityLevel,
    medicalConditions = [],
    allergies = []
  } = req.body;

  const parsedAge = age === '' || age == null ? null : Number(age);
  const parsedHeight = height === '' || height == null ? null : Number(height);
  const parsedWeight = weight === '' || weight == null ? null : Number(weight);

  const parsedGender = gender || null;
  const parsedActivity = activityLevel || null;
  const parsedPhone = phone?.trim() || null;

  const validActivities = [
    'sedentary',
    'light',
    'moderate',
    'active',
    'very_active'
  ];

  const parsedEmail = email?.trim();
  const parsedFirstName = firstName?.trim() || null;
  const parsedLastName = lastName?.trim() || null;
  const parsedBio = bio?.trim() || null;

  if (!parsedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsedEmail)) {
    return res.status(400).json({
      error: { message: 'Email không hợp lệ' }
    });
  }

  if (parsedPhone && !/^[0-9]{10,11}$/.test(parsedPhone)) {
    return res.status(400).json({
      error: { message: 'Số điện thoại phải có 10 hoặc 11 chữ số' }
    });
  }

  if (
    parsedAge !== null &&
    (!Number.isInteger(parsedAge) || parsedAge <= 0 || parsedAge >= 120)
  ) {
    return res.status(400).json({
      error: { message: 'Tuổi không hợp lệ' }
    });
  }

  if (
    parsedGender !== null &&
    !['male', 'female', 'other'].includes(parsedGender)
  ) {
    return res.status(400).json({
      error: { message: 'Giới tính không hợp lệ' }
    });
  }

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

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const userResult = await client.query(
      `UPDATE users
       SET first_name = $1,
           last_name = $2,
           email = $3,
           phone = $4,
           bio = $5,
           updated_at = NOW()
       WHERE user_id = $6
       RETURNING first_name, last_name, email, phone, bio, role`,
      [
        parsedFirstName,
        parsedLastName,
        parsedEmail,
        parsedPhone,
        parsedBio,
        req.user.userId
      ]
    );

    if (userResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: { message: 'Không tìm thấy tài khoản' }
      });
    }

    const profileResult = await client.query(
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

    await client.query('COMMIT');

    return res.json({
      message: 'Cập nhật hồ sơ thành công',
      profile: {
        ...userResult.rows[0],
        ...profileResult.rows[0]
      }
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update profile error:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        error: { message: 'Email hoặc số điện thoại đã được sử dụng' }
      });
    }

    return res.status(500).json({
      error: { message: 'Không thể cập nhật hồ sơ' }
    });
  } finally {
    client.release();
  }
});

module.exports = router;
