const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');
const { writeAuditLog } = require('../utils/audit');

router.use(authMiddleware);

// GET /api/alerts
router.get('/', async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      `SELECT alert_id, type, title, message, is_read, created_at
       FROM alerts
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );

    const alerts = result.rows.map(alert => ({
      alertId: alert.alert_id,
      type: alert.type,
      title: alert.title,
      message: alert.message,
      isRead: alert.is_read,
      createdAt: alert.created_at
    }));

    return res.status(200).json({
      alerts,
      unreadCount: alerts.filter(alert => !alert.isRead).length
    });
  } catch (error) {
    console.error('Get alerts error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể lấy danh sách cảnh báo',
        code: 'GET_ALERTS_ERROR'
      }
    });
  }
});

// PUT /api/alerts/:alertId/read
router.put('/:alertId/read', async (req, res) => {
  try {
    const userId = req.user.userId;
    const { alertId } = req.params;

    const result = await pool.query(
      `UPDATE alerts
       SET is_read = TRUE
       WHERE alert_id = $1 AND user_id = $2
       RETURNING alert_id`,
      [alertId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy cảnh báo',
          code: 'ALERT_NOT_FOUND'
        }
      });
    }
    await writeAuditLog({
      userId,
      actionType: 'MARK_ALERT_READ',
      entityType: 'alert',
      entityId: result.rows[0].alert_id,
      status: 'success'
    });

    return res.status(200).json({
      message: 'Đã đánh dấu cảnh báo là đã đọc',
      alertId: result.rows[0].alert_id
    });
  } catch (error) {
    console.error('Mark alert read error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể cập nhật cảnh báo',
        code: 'UPDATE_ALERT_ERROR'
      }
    });
  }
});

module.exports = router;