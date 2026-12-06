const { pool } = require('../db/database');

/**
 * Ghi nhật ký thao tác vào bảng audit_logs.
 */
async function writeAuditLog({
  userId = null,
  actionType,
  entityType = null,
  entityId = null,
  status = 'success'
}) {
  try {
    await pool.query(
      `INSERT INTO audit_logs
        (user_id, action_type, entity_type, entity_id, status)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, actionType, entityType, entityId, status]
    );
  } catch (error) {
    // Không làm gián đoạn API chính nếu ghi log thất bại.
    console.error('[AUDIT LOG ERROR]', error.message);
  }
}

module.exports = { writeAuditLog };