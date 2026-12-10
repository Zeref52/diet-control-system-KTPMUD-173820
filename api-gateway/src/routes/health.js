'use strict';

/**
 * Kế hoạch cá nhân: BMI, BMR/TDEE, mục tiêu cân nặng, lộ trình, lịch ăn theo nhịp sinh hoạt.
 *
 * GET  /api/health           -> kế hoạch hiện tại (hoặc configured=false nếu thiếu thông tin)
 * POST /api/health/preview   -> tính thử, không lưu
 * PUT  /api/health/plan      -> lưu hồ sơ cơ thể + kế hoạch, cập nhật chỉ tiêu dinh dưỡng (goals)
 * POST /api/health/weight    -> ghi cân nặng hôm nay
 */

const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');
const nutrition = require('../services/nutrition');

router.use(authMiddleware);

const ACTIVITIES = Object.keys(nutrition.ACTIVITY_FACTORS);

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function num(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

async function loadProfile(userId) {
  const { rows } = await pool.query(
    `SELECT age, gender, height::float8 AS height, weight::float8 AS weight,
            activity_level, medical_conditions, allergies,
            goal_type, target_weight::float8 AS target_weight,
            weekly_rate::float8 AS weekly_rate, chronotype, meal_schedule,
            TO_CHAR(plan_start_date, 'YYYY-MM-DD') AS plan_start_date
     FROM profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0] || null;
}

/**
 * Gộp body với hồ sơ đã lưu rồi kiểm tra. Trả về { input } hoặc { error }.
 */
function buildInput(body, saved) {
  const src = body || {};
  const pick = (key, column) => (Object.prototype.hasOwnProperty.call(src, key) ? src[key] : saved?.[column]);

  const age = num(pick('age', 'age'));
  const height = num(pick('height', 'height'));
  const weight = num(pick('weight', 'weight'));
  const gender = pick('gender', 'gender') || null;
  const activityLevel = pick('activityLevel', 'activity_level') || 'sedentary';

  const missing = [];
  if (age == null) missing.push('age');
  if (height == null) missing.push('height');
  if (weight == null) missing.push('weight');
  if (!gender) missing.push('gender');
  if (missing.length) return { missing };

  if (!Number.isInteger(age) || age < 10 || age > 100) {
    return { error: 'Tuổi phải là số nguyên từ 10 đến 100' };
  }
  if (Number.isNaN(height) || height < 100 || height > 230) {
    return { error: 'Chiều cao phải từ 100 đến 230 cm' };
  }
  if (Number.isNaN(weight) || weight < 25 || weight > 300) {
    return { error: 'Cân nặng phải từ 25 đến 300 kg' };
  }
  if (!['male', 'female', 'other'].includes(gender)) {
    return { error: 'Giới tính không hợp lệ' };
  }
  if (!ACTIVITIES.includes(activityLevel)) {
    return { error: 'Mức độ vận động không hợp lệ' };
  }

  const goalType = pick('goalType', 'goal_type') || undefined;
  if (goalType !== undefined && !['lose', 'maintain', 'gain'].includes(goalType)) {
    return { error: 'Mục tiêu phải là giảm, giữ hoặc tăng cân' };
  }

  const targetWeight = num(pick('targetWeight', 'target_weight'));
  if (Number.isNaN(targetWeight) || (targetWeight != null && (targetWeight < 25 || targetWeight > 300))) {
    return { error: 'Cân nặng đích phải từ 25 đến 300 kg' };
  }

  const weeklyRate = num(pick('weeklyRate', 'weekly_rate'));
  if (Number.isNaN(weeklyRate) || (weeklyRate != null && (weeklyRate < 0 || weeklyRate > 1))) {
    return { error: 'Tốc độ thay đổi cân nặng phải từ 0 đến 1 kg/tuần' };
  }

  const chronotype = pick('chronotype', 'chronotype') || 'office';
  if (!nutrition.CHRONOTYPES[chronotype]) {
    return { error: 'Nhịp sinh hoạt không hợp lệ' };
  }

  let schedule = Object.prototype.hasOwnProperty.call(src, 'schedule')
    ? src.schedule
    : saved?.meal_schedule;
  // Đổi nhịp sinh hoạt mà không gửi lịch riêng -> dùng lịch mẫu mới
  if (!Object.prototype.hasOwnProperty.call(src, 'schedule') && src.chronotype && saved?.chronotype !== src.chronotype) {
    schedule = null;
  }
  if (schedule != null) {
    const normalized = nutrition.normalizeSchedule(schedule);
    if (normalized.error) return { error: normalized.error };
    schedule = normalized.slots;
  }

  const medicalConditions = Array.isArray(src.medicalConditions)
    ? src.medicalConditions
    : (saved?.medical_conditions || []);
  if (!medicalConditions.every((x) => typeof x === 'string')) {
    return { error: 'Bệnh lý phải là danh sách văn bản' };
  }

  return {
    input: {
      age,
      height,
      weight,
      gender,
      activityLevel,
      goalType,
      targetWeight: targetWeight ?? undefined,
      weeklyRate: weeklyRate ?? undefined,
      chronotype,
      schedule,
      medicalConditions,
      // Lộ trình luôn tính từ cân nặng hiện tại, bắt đầu từ hôm nay
      startDate: new Date()
    }
  };
}

async function weightHistory(userId) {
  const { rows } = await pool.query(
    `SELECT TO_CHAR(log_date, 'YYYY-MM-DD') AS date, weight::float8 AS weight
     FROM weight_logs WHERE user_id = $1
     ORDER BY log_date DESC LIMIT 60`,
    [userId]
  );
  return rows.reverse();
}

const CHRONOTYPE_OPTIONS = Object.entries(nutrition.CHRONOTYPES).map(([key, v]) => ({
  key,
  label: v.label,
  description: v.description,
  wake: v.wake,
  sleep: v.sleep,
  slots: v.slots
}));

// GET /api/health
router.get('/', async (req, res, next) => {
  try {
    const saved = await loadProfile(req.user.userId);
    const built = buildInput({}, saved);
    const options = {
      chronotypes: CHRONOTYPE_OPTIONS,
      activities: ACTIVITIES.map((key) => ({ key, label: nutrition.ACTIVITY_LABELS[key], factor: nutrition.ACTIVITY_FACTORS[key] })),
      weeklyRates: nutrition.WEEKLY_RATES
    };

    if (built.missing || built.error) {
      return res.json({
        configured: false,
        missing: built.missing || [],
        profile: saved,
        options
      });
    }

    return res.json({
      configured: Boolean(saved?.chronotype),
      profile: saved,
      plan: nutrition.buildPlan(built.input),
      weights: await weightHistory(req.user.userId),
      options
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/health/preview
router.post('/preview', async (req, res, next) => {
  try {
    const saved = await loadProfile(req.user.userId);
    const built = buildInput(req.body, saved);
    if (built.missing) {
      return res.status(400).json({
        error: { message: 'Hãy nhập đủ tuổi, giới tính, chiều cao và cân nặng', code: 'MISSING_FIELDS', fields: built.missing }
      });
    }
    if (built.error) {
      return res.status(400).json({ error: { message: built.error, code: 'INVALID_INPUT' } });
    }
    return res.json({ plan: nutrition.buildPlan(built.input) });
  } catch (error) {
    next(error);
  }
});

// PUT /api/health/plan
router.put('/plan', async (req, res, next) => {
  const userId = req.user.userId;
  let client;
  try {
    const saved = await loadProfile(userId);
    const built = buildInput(req.body, saved);
    if (built.missing) {
      return res.status(400).json({
        error: { message: 'Hãy nhập đủ tuổi, giới tính, chiều cao và cân nặng', code: 'MISSING_FIELDS', fields: built.missing }
      });
    }
    if (built.error) {
      return res.status(400).json({ error: { message: built.error, code: 'INVALID_INPUT' } });
    }

    // Đổi mục tiêu / cân nặng đích -> bắt đầu lộ trình mới từ hôm nay
    const restart = !saved?.plan_start_date
      || saved.goal_type !== built.input.goalType
      || Number(saved.target_weight) !== Number(built.input.targetWeight);

    const plan = nutrition.buildPlan(built.input);
    const today = req.body?.today && isValidDate(req.body.today)
      ? req.body.today
      : nutrition.toDateString(new Date());
    const startDate = restart ? today : saved.plan_start_date;

    client = await pool.connect();
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO profiles (
         user_id, age, gender, height, weight, activity_level, medical_conditions,
         goal_type, target_weight, weekly_rate, chronotype, meal_schedule, plan_start_date, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         age = EXCLUDED.age,
         gender = EXCLUDED.gender,
         height = EXCLUDED.height,
         weight = EXCLUDED.weight,
         activity_level = EXCLUDED.activity_level,
         medical_conditions = EXCLUDED.medical_conditions,
         goal_type = EXCLUDED.goal_type,
         target_weight = EXCLUDED.target_weight,
         weekly_rate = EXCLUDED.weekly_rate,
         chronotype = EXCLUDED.chronotype,
         meal_schedule = EXCLUDED.meal_schedule,
         plan_start_date = EXCLUDED.plan_start_date,
         updated_at = NOW()`,
      [
        userId,
        built.input.age,
        built.input.gender,
        built.input.height,
        built.input.weight,
        built.input.activityLevel,
        built.input.medicalConditions,
        plan.goalType,
        plan.targetWeight,
        plan.weeklyRate,
        plan.chronotype,
        JSON.stringify(plan.schedule.map(({ targetCalories, ...slot }) => slot)),
        startDate
      ]
    );

    await client.query(
      `INSERT INTO goals (
         user_id, target_calories, target_carbs, target_protein, target_fat,
         target_fiber, target_sugar, target_sodium, start_date, end_date, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         target_calories = EXCLUDED.target_calories,
         target_carbs = EXCLUDED.target_carbs,
         target_protein = EXCLUDED.target_protein,
         target_fat = EXCLUDED.target_fat,
         target_fiber = EXCLUDED.target_fiber,
         target_sugar = EXCLUDED.target_sugar,
         target_sodium = EXCLUDED.target_sodium,
         start_date = EXCLUDED.start_date,
         end_date = EXCLUDED.end_date,
         updated_at = NOW()`,
      [
        userId,
        plan.dailyCalories,
        plan.macros.carbs,
        plan.macros.protein,
        plan.macros.fat,
        plan.macros.fiber,
        plan.macros.sugar,
        plan.macros.sodium,
        startDate,
        plan.goalDate && plan.goalDate >= startDate ? plan.goalDate : null
      ]
    );

    await client.query(
      `INSERT INTO weight_logs (user_id, log_date, weight)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, log_date) DO UPDATE SET weight = EXCLUDED.weight`,
      [userId, today, built.input.weight]
    );

    await client.query('COMMIT');

    return res.json({
      message: 'Đã lưu kế hoạch cá nhân',
      configured: true,
      plan,
      weights: await weightHistory(userId)
    });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    if (client) client.release();
  }
});

// POST /api/health/weight  { weight, date? }
router.post('/weight', async (req, res, next) => {
  try {
    const weight = num(req.body?.weight);
    const date = req.body?.date || nutrition.toDateString(new Date());
    if (weight == null || Number.isNaN(weight) || weight < 25 || weight > 300) {
      return res.status(400).json({ error: { message: 'Cân nặng phải từ 25 đến 300 kg', code: 'INVALID_WEIGHT' } });
    }
    if (!isValidDate(date)) {
      return res.status(400).json({ error: { message: 'Ngày không hợp lệ', code: 'INVALID_DATE' } });
    }

    await pool.query(
      `INSERT INTO weight_logs (user_id, log_date, weight) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, log_date) DO UPDATE SET weight = EXCLUDED.weight`,
      [req.user.userId, date, weight]
    );
    await pool.query(
      `UPDATE profiles SET weight = $2, updated_at = NOW() WHERE user_id = $1`,
      [req.user.userId, weight]
    );

    return res.status(201).json({
      message: 'Đã ghi cân nặng',
      weights: await weightHistory(req.user.userId)
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
