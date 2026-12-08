
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');

router.use(authMiddleware);

const VALID_TYPES = [
  'balanced',
  'vegetables',
  'regular',
  'tracking',
  'custom'
];

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

// GET /api/plans
// Lấy kế hoạch của người dùng hiện tại
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        p.plan_id,
        p.type,
        p.title,
        p.description,
        p.duration,
        p.start_date,
        COALESCE(
          ARRAY_AGG(
            TO_CHAR(l.completed_date, 'YYYY-MM-DD')
          ) FILTER (WHERE l.completed_date IS NOT NULL),
          ARRAY[]::text[]
        ) AS completed_dates
      FROM plans p
      LEFT JOIN plan_logs l ON l.plan_id = p.plan_id
      WHERE p.user_id = $1
      GROUP BY p.plan_id`,
      [req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(200).json({ plan: null });
    }

    const row = result.rows[0];

    return res.status(200).json({
      plan: {
        planId: row.plan_id,
        type: row.type,
        title: row.title,
        description: row.description,
        duration: row.duration,
        startDate: row.start_date,
        completedDates: row.completed_dates.sort()
      }
    });
  } catch (error) {
    console.error('GET plans error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể lấy kế hoạch',
        code: 'GET_PLANS_ERROR'
      }
    });
  }
});

// POST /api/plans
// Tạo hoặc cập nhật kế hoạch
router.post('/', async (req, res) => {
  try {
    const userId = req.user.userId;

    const {
      type,
      title,
      description,
      duration,
      startDate
    } = req.body;

    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({
        error: {
          message: 'Loại kế hoạch không hợp lệ',
          code: 'INVALID_PLAN_TYPE'
        }
      });
    }

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      typeof description !== 'string' ||
      !description.trim()
    ) {
      return res.status(400).json({
        error: {
          message: 'Tên và mô tả kế hoạch không được để trống',
          code: 'MISSING_FIELDS'
        }
      });
    }

    if (
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 365
    ) {
      return res.status(400).json({
        error: {
          message: 'Thời lượng phải từ 1 đến 365 ngày',
          code: 'INVALID_DURATION'
        }
      });
    }

    if (!isValidDate(startDate)) {
      return res.status(400).json({
        error: {
          message: 'Ngày bắt đầu không hợp lệ',
          code: 'INVALID_START_DATE'
        }
      });
    }

    const result = await pool.query(
      `INSERT INTO plans (
        user_id, type, title, description, duration, start_date
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (user_id)
      DO UPDATE SET
        type = EXCLUDED.type,
        title = EXCLUDED.title,
        description = EXCLUDED.description,
        duration = EXCLUDED.duration,
        start_date = EXCLUDED.start_date,
        updated_at = NOW()
      RETURNING
        plan_id, type, title, description, duration, start_date`,
      [
        userId,
        type,
        title.trim(),
        description.trim(),
        duration,
        startDate
      ]
    );

    const row = result.rows[0];

    // Xóa lịch sử hoàn thành cũ khi thay đổi kế hoạch
    await pool.query(
      'DELETE FROM plan_logs WHERE plan_id = $1',
      [row.plan_id]
    );

    return res.status(200).json({
      message: 'Lưu kế hoạch thành công',
      plan: {
        planId: row.plan_id,
        type: row.type,
        title: row.title,
        description: row.description,
        duration: row.duration,
        startDate: row.start_date,
        completedDates: []
      }
    });
  } catch (error) {
    console.error('POST plans error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể lưu kế hoạch',
        code: 'SAVE_PLAN_ERROR'
      }
    });
  }
});

// POST /api/plans/:planId/logs
// Đánh dấu hoàn thành một ngày
router.post('/:planId/logs', async (req, res) => {
  try {
    const { planId } = req.params;
    const { completedDate } = req.body;

    if (!isValidDate(completedDate)) {
      return res.status(400).json({
        error: {
          message: 'Ngày hoàn thành không hợp lệ',
          code: 'INVALID_COMPLETED_DATE'
        }
      });
    }

    const result = await pool.query(
      `INSERT INTO plan_logs (plan_id, completed_date)
       SELECT plan_id, $3
       FROM plans
       WHERE plan_id = $1 AND user_id = $2
       ON CONFLICT (plan_id, completed_date) DO NOTHING
       RETURNING log_id`,
      [planId, req.user.userId, completedDate]
    );

    const check = await pool.query(
      'SELECT plan_id FROM plans WHERE plan_id = $1 AND user_id = $2',
      [planId, req.user.userId]
    );

    if (check.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy kế hoạch',
          code: 'PLAN_NOT_FOUND'
        }
      });
    }

    return res.status(200).json({
      message: 'Đã cập nhật ngày hoàn thành',
      completed: true
    });
  } catch (error) {
    console.error('POST plan log error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể cập nhật tiến độ',
        code: 'PLAN_LOG_ERROR'
      }
    });
  }
});

// DELETE /api/plans/:planId/logs/:date
// Bỏ đánh dấu hoàn thành
router.delete('/:planId/logs/:date', async (req, res) => {
  try {
    const { planId, date } = req.params;

    if (!isValidDate(date)) {
      return res.status(400).json({
        error: {
          message: 'Ngày không hợp lệ',
          code: 'INVALID_DATE'
        }
      });
    }

    const result = await pool.query(
      `DELETE FROM plan_logs l
       USING plans p
       WHERE l.plan_id = p.plan_id
         AND p.plan_id = $1
         AND p.user_id = $2
         AND l.completed_date = $3
       RETURNING l.log_id`,
      [planId, req.user.userId, date]
    );

    return res.status(200).json({
      message: 'Đã cập nhật tiến độ',
      completed: false
    });
  } catch (error) {
    console.error('DELETE plan log error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể cập nhật tiến độ',
        code: 'DELETE_PLAN_LOG_ERROR'
      }
    });
  }
});

// DELETE /api/plans/:planId
// Xóa kế hoạch hiện tại
router.delete('/:planId', async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM plans
       WHERE plan_id = $1 AND user_id = $2
       RETURNING plan_id`,
      [req.params.planId, req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy kế hoạch',
          code: 'PLAN_NOT_FOUND'
        }
      });
    }

    return res.status(200).json({
      message: 'Đã xóa kế hoạch thành công'
    });
  } catch (error) {
    console.error('DELETE plan error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể xóa kế hoạch',
        code: 'DELETE_PLAN_ERROR'
      }
    });
  }
});

module.exports = router;
