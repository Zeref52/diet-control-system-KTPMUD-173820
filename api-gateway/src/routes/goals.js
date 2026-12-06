
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');
const { writeAuditLog } = require('../utils/audit');

// Tất cả API Goals đều yêu cầu đăng nhập
router.use(authMiddleware);

// Các trường số bắt buộc
const REQUIRED_FIELDS = [
  'targetCalories',
  'targetCarbs',
  'targetProtein',
  'targetFat'
];

// Các trường số tùy chọn
const OPTIONAL_FIELDS = [
  'targetFiber',
  'targetSugar',
  'targetSodium'
];

// Kiểm tra ngày theo định dạng YYYY-MM-DD
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// GET /api/goals
// Lấy mục tiêu dinh dưỡng của người đang đăng nhập
router.get('/', async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      `SELECT
        goal_id,
        target_calories,
        target_carbs,
        target_protein,
        target_fat,
        target_fiber,
        target_sugar,
        target_sodium,
        start_date,
        end_date,
        updated_at
      FROM goals
      WHERE user_id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(200).json({});
    }

    const row = result.rows[0];

    return res.status(200).json({
      goalId: row.goal_id,
      targetCalories: Number(row.target_calories),
      targetCarbs: Number(row.target_carbs),
      targetProtein: Number(row.target_protein),
      targetFat: Number(row.target_fat),
      targetFiber: row.target_fiber === null ? null : Number(row.target_fiber),
      targetSugar: row.target_sugar === null ? null : Number(row.target_sugar),
      targetSodium: row.target_sodium === null ? null : Number(row.target_sodium),
      startDate: row.start_date,
      endDate: row.end_date,
      updatedAt: row.updated_at
    });

  } catch (error) {
    console.error('GET goals error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể lấy mục tiêu dinh dưỡng',
        code: 'GET_GOALS_ERROR'
      }
    });
  }
});

// POST /api/goals
// Tạo mới hoặc cập nhật mục tiêu dinh dưỡng
router.post('/', async (req, res) => {
  try {
    const userId = req.user.userId;

    const {
      targetCalories,
      targetCarbs,
      targetProtein,
      targetFat,
      targetFiber,
      targetSugar,
      targetSodium,
      startDate,
      endDate
    } = req.body;

    // 1. Kiểm tra các trường bắt buộc
    if (
      REQUIRED_FIELDS.some(field => req.body[field] == null)
    ) {
      return res.status(400).json({
        error: {
          message: 'Các mục tiêu dinh dưỡng là bắt buộc',
          code: 'MISSING_FIELDS'
        }
      });
    }

    // 2. Kiểm tra các trường số
    const requiredValues = [
      targetCalories,
      targetCarbs,
      targetProtein,
      targetFat
    ];

    if (
      requiredValues.some(
        value => typeof value !== 'number' ||
          !Number.isFinite(value) ||
          value < 0
      )
    ) {
      return res.status(400).json({
        error: {
          message: 'Các mục tiêu phải là số không âm',
          code: 'INVALID_GOALS'
        }
      });
    }

    // 3. Kiểm tra các trường số tùy chọn
    const optionalValues = [
      targetFiber,
      targetSugar,
      targetSodium
    ];

    if (
      optionalValues.some(
        value => value != null &&
          (typeof value !== 'number' ||
            !Number.isFinite(value) ||
            value < 0)
      )
    ) {
      return res.status(400).json({
        error: {
          message: 'Các mục tiêu dinh dưỡng tùy chọn phải là số không âm',
          code: 'INVALID_GOALS'
        }
      });
    }

    // 4. Kiểm tra ngày bắt đầu và ngày kết thúc
    if (startDate != null && !isValidDate(startDate)) {
      return res.status(400).json({
        error: {
          message: 'Ngày bắt đầu không hợp lệ',
          code: 'INVALID_START_DATE'
        }
      });
    }

    if (endDate != null && !isValidDate(endDate)) {
      return res.status(400).json({
        error: {
          message: 'Ngày kết thúc không hợp lệ',
          code: 'INVALID_END_DATE'
        }
      });
    }

    if (
      startDate != null &&
      endDate != null &&
      startDate > endDate
    ) {
      return res.status(400).json({
        error: {
          message: 'Ngày bắt đầu không được sau ngày kết thúc',
          code: 'INVALID_DATE_RANGE'
        }
      });
    }

    // 5. Lưu vào PostgreSQL
    // Nếu user_id đã tồn tại thì cập nhật mục tiêu cũ
    const result = await pool.query(
      `INSERT INTO goals (
        user_id,
        target_calories,
        target_carbs,
        target_protein,
        target_fat,
        target_fiber,
        target_sugar,
        target_sodium,
        start_date,
        end_date
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (user_id)
      DO UPDATE SET
        target_calories = EXCLUDED.target_calories,
        target_carbs = EXCLUDED.target_carbs,
        target_protein = EXCLUDED.target_protein,
        target_fat = EXCLUDED.target_fat,
        target_fiber = EXCLUDED.target_fiber,
        target_sugar = EXCLUDED.target_sugar,
        target_sodium = EXCLUDED.target_sodium,
        start_date = EXCLUDED.start_date,
        end_date = EXCLUDED.end_date,
        updated_at = NOW()
      RETURNING
        goal_id,
        target_calories,
        target_carbs,
        target_protein,
        target_fat,
        target_fiber,
        target_sugar,
        target_sodium,
        start_date,
        end_date,
        updated_at`,
      [
        userId,
        targetCalories,
        targetCarbs,
        targetProtein,
        targetFat,
        targetFiber ?? null,
        targetSugar ?? null,
        targetSodium ?? null,
        startDate ?? null,
        endDate ?? null
      ]
    );

    const row = result.rows[0];

// Ghi nhật ký tạo hoặc cập nhật mục tiêu
await writeAuditLog({
  userId,
  actionType: 'UPDATE_GOALS',
  entityType: 'goal',
  entityId: row.goal_id,
  status: 'success'
});

    return res.status(200).json({
      message: 'Cập nhật mục tiêu thành công',
      goals: {
        goalId: row.goal_id,
        targetCalories: Number(row.target_calories),
        targetCarbs: Number(row.target_carbs),
        targetProtein: Number(row.target_protein),
        targetFat: Number(row.target_fat),
        targetFiber: row.target_fiber === null ? null : Number(row.target_fiber),
        targetSugar: row.target_sugar === null ? null : Number(row.target_sugar),
        targetSodium: row.target_sodium === null ? null : Number(row.target_sodium),
        startDate: row.start_date,
        endDate: row.end_date,
        updatedAt: row.updated_at
      }
    });

  } catch (error) {
    console.error('POST goals error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể cập nhật mục tiêu dinh dưỡng',
        code: 'UPDATE_GOALS_ERROR'
      }
    });
  }
});

module.exports = router;
