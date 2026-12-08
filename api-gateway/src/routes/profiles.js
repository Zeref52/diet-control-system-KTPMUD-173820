

'use strict';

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
         u.avatar_url,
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

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: { message: 'Không tìm thấy tài khoản' }
      });
    }

    return res.json({ profile: result.rows[0] });
  } catch (error) {
    console.error('[GET PROFILE ERROR]', error);

    return res.status(500).json({
      error: { message: 'Không thể lấy hồ sơ cá nhân' }
    });
  }
});

// POST /api/profile
router.post('/', async (req, res) => {
  const body = req.body || {};

  const {
    firstName,
    lastName,
    email,
    phone,
    bio,
    avatarUrl,
    age,
    gender,
    height,
    weight,
    activityLevel,
    medicalConditions = [],
    allergies = []
  } = body;

  const has = (key) =>
    Object.prototype.hasOwnProperty.call(body, key);

  const parsedEmail = typeof email === 'string'
    ? email.trim().toLowerCase()
    : '';

  const parsedPhone = typeof phone === 'string'
    ? phone.trim() || null
    : null;

  const parsedFirstName = typeof firstName === 'string'
    ? firstName.trim() || null
    : null;

  const parsedLastName = typeof lastName === 'string'
    ? lastName.trim() || null
    : null;

  const parsedBio = typeof bio === 'string'
    ? bio.trim() || null
    : null;

  const parsedAge = age === '' || age == null ? null : Number(age);
  const parsedHeight = height === '' || height == null ? null : Number(height);
  const parsedWeight = weight === '' || weight == null ? null : Number(weight);

  const parsedGender = gender || null;
  const parsedActivity = activityLevel || null;

  const validActivities = [
    'sedentary',
    'light',
    'moderate',
    'active',
    'very_active'
  ];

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

  if (has('avatarUrl') && avatarUrl !== null && avatarUrl !== '') {
    const validAvatar =
      typeof avatarUrl === 'string' &&
      /^data:image\/(jpeg|png|webp);base64,/.test(avatarUrl) &&
      avatarUrl.length <= 3500000;

    if (!validAvatar) {
      return res.status(400).json({
        error: { message: 'Ảnh đại diện không hợp lệ hoặc quá lớn' }
      });
    }
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query('BEGIN');
    transactionStarted = true;

    const userResult = await client.query(
      `UPDATE users
       SET email = $1,
           phone = CASE WHEN $2 THEN $3 ELSE phone END,
           first_name = CASE WHEN $4 THEN $5 ELSE first_name END,
           last_name = CASE WHEN $6 THEN $7 ELSE last_name END,
           bio = CASE WHEN $8 THEN $9 ELSE bio END,
           avatar_url = CASE WHEN $10 THEN $11 ELSE avatar_url END,
           updated_at = NOW()
       WHERE user_id = $12
       RETURNING first_name, last_name, email, phone,
                 bio, avatar_url, role`,
      [
        parsedEmail,
        has('phone'),
        parsedPhone,
        has('firstName'),
        parsedFirstName,
        has('lastName'),
        parsedLastName,
        has('bio'),
        parsedBio,
        has('avatarUrl'),
        avatarUrl || null,
        req.user.userId
      ]
    );

    if (userResult.rowCount === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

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
    transactionStarted = false;

    return res.json({
      message: 'Cập nhật hồ sơ thành công',
      profile: {
        ...userResult.rows[0],
        ...profileResult.rows[0]
      }
    });
  } catch (error) {
    if (transactionStarted && client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('[PROFILE ROLLBACK ERROR]', rollbackError);
      }
    }

    console.error('[UPDATE PROFILE ERROR]', error);

    if (error.code === '23505') {
      return res.status(409).json({
        error: { message: 'Email hoặc số điện thoại đã được sử dụng' }
      });
    }

    return res.status(500).json({
      error: { message: 'Không thể cập nhật hồ sơ' }
    });
  } finally {
    if (client) {
      client.release();
    }
  }
});

module.exports = router;
