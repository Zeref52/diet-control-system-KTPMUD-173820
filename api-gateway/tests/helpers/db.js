// Tiện ích cho test tích hợp: xóa dữ liệu người dùng giữa các lần chạy, giữ nguyên bảng foods (dữ liệu seed)
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'diet_control',
});

// Không dùng TRUNCATE ... CASCADE vì sẽ xóa luôn bảng foods (foods.created_by tham chiếu users)
const USER_TABLES = ['weight_logs', 'plan_logs', 'plans', 'meal_items', 'meals', 'alerts', 'reports', 'goals', 'profiles', 'audit_logs', 'delegations'];

async function resetDb() {
  for (const table of USER_TABLES) {
    await pool.query(`DELETE FROM ${table}`);
  }
  await pool.query('DELETE FROM foods WHERE created_by IS NOT NULL');
  await pool.query('DELETE FROM users');
}

async function closeDb() {
  await pool.end();
}

module.exports = { pool, resetDb, closeDb };

