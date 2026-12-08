
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');

router.use(authMiddleware);

// Lấy kế hoạch của tài khoản đang đăng nhập
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        p.plan_id,
        p.goal_type,
        p.title,
        p.description,
        p.duration_days,
        p.start_date,
        COALESCE(
          json_agg(
            json_build_object(
              'completedDate', l.completed_date
            )
            ORDER BY l.completed_date
          ) FILTER (WHERE l.log_id IS NOT NULL),
          '[]'
        ) AS completed_dates
      FROM goal_plans p
      LEFT JOIN goal_plan_logs l ON l.plan_id = p.plan_id
      WHERE p.user_id = $1
      GROUP BY p.plan_id
      ORDER BY p.start_date DESC
      LIMIT 1`,
      [req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.json({ plan: null });
    }

    const row = result.rows[0];

    return res.json({
      plan: {
        planId: row.plan_id,
        type: row.goal_type,
        title: row.title,
        description: row.description,
        duration: row.duration_days,
        startDate: row.start_date,
        completedDates: row.completed_dates.map(
          item => String(item.completedDate).slice(0, 10)
        )
      }
    });
  } catch (error) {
    console.error('GET plans error:', error);
    return res.status(500).json({
      error: { message: 'Không thể lấy kế hoạch' }
    });
  }
});

// Tạo kế hoạch mới
router.post('/', async (req, res) => {
  try {
    const {
      type,
      title,
      description,
      duration,
      startDate
    } = req.body;

    if (
      !type ||
      !title ||
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 365
    ) {
      return res.status(400).json({
        error: { message: 'Thông tin kế hoạch không hợp lệ' }
      });
    }

    const result = await pool.query(
      `INSERT INTO goal_plans (
        user_id, goal_type, title, description,
        duration_days, start_date
      )
      VALUES (
        $1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE)
      )
      RETURNING plan_id, goal_type, title, description,
                duration_days, start_date`,
      [
        req.user.userId,
        type,
        title.trim(),
        description || null,
        duration,
        startDate || null
      ]
    );

    const row = result.rows[0];

    return res.status(201).json({
      message: 'Tạo kế hoạch thành công',
      plan: {
        planId: row.plan_id,
        type: row.goal_type,
        title: row.title,
        description: row.description,
        duration: row.duration_days,
        startDate: row.start_date,
        completedDates: []
      }
    });
  } catch (error) {
    console.error('POST plans error:', error);
    return res.status(500).json({
      error: { message: 'Không thể tạo kế hoạch' }
    });
  }
});

// Đánh dấu hoàn thành một ngày
router.post('/:planId/logs', async (req, res) => {
  try {
    const { planId } = req.params;
    const { completedDate } = req.body;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(completedDate || '')
    ) {
      return res.status(400).json({
        error: { message: 'Thông tin ngày hoàn thành không hợp lệ' }
      });
    }

    const result = await pool.query(
      `INSERT INTO goal_plan_logs (plan_id, completed_date)
       SELECT plan_id, $3::date
       FROM goal_plans
       WHERE plan_id = $1 AND user_id = $2
       ON CONFLICT (plan_id, completed_date) DO NOTHING
       RETURNING log_id`,
      [planId, req.user.userId, completedDate]
    );

    const exists = await pool.query(
      `SELECT 1 FROM goal_plans
       WHERE plan_id = $1 AND user_id = $2`,
      [planId, req.user.userId]
    );

    if (exists.rows.length === 0) {
      return res.status(404).json({
        error: { message: 'Không tìm thấy kế hoạch' }
      });
    }

    return res.json({
      message: 'Đã cập nhật tiến độ',
      completed: true
    });
  } catch (error) {
    console.error('POST plan log error:', error);
    return res.status(500).json({
      error: { message: 'Không thể cập nhật tiến độ' }
    });
  }
});

// Bỏ đánh dấu hoàn thành
router.delete('/:planId/logs/:date', async (req, res) => {
  try {
    await pool.query(
      `DELETE FROM goal_plan_logs l
       USING goal_plans p
       WHERE l.plan_id = p.plan_id
         AND p.plan_id = $1
         AND p.user_id = $2
         AND l.completed_date = $3::date`,
      [req.params.planId, req.user.userId, req.params.date]
    );

    return res.json({ message: 'Đã bỏ đánh dấu hoàn thành' });
  } catch (error) {
    console.error('DELETE plan log error:', error);
    return res.status(500).json({
      error: { message: 'Không thể cập nhật tiến độ' }
    });
  }
});

// Xóa kế hoạch
router.delete('/:planId', async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM goal_plans
       WHERE plan_id = $1 AND user_id = $2
       RETURNING plan_id`,
      [req.params.planId, req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: { message: 'Không tìm thấy kế hoạch' }
      });
    }

    return res.json({ message: 'Đã xóa kế hoạch' });
  } catch (error) {
    console.error('DELETE plan error:', error);
    return res.status(500).json({
      error: { message: 'Không thể xóa kế hoạch' }
    });
  }
});

module.exports = router;


