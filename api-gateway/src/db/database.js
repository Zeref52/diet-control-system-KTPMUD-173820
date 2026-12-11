'use strict';

require('dotenv').config();

const { Pool } = require('pg');

/**
 * Kết nối PostgreSQL.
 * - Khi deploy (Neon / Vercel): dùng biến DATABASE_URL (có SSL).
 * - Khi chạy máy cá nhân / CI: dùng DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME.
 */
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

const pool = connectionString
  ? new Pool({
    connectionString,
    ssl: /sslmode=disable/.test(connectionString) ? false : { rejectUnauthorized: false },
    max: Number(process.env.DB_POOL_MAX || 5),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000
  })
  : new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

pool.on('error', (error) => {
  console.error('[PostgreSQL] Unexpected error:', error.message);
});

async function testConnection() {
  try {
    const result = await pool.query('SELECT NOW() AS current_time');
    console.log('[PostgreSQL] Connected successfully!');
    console.log('[PostgreSQL] Server time:', result.rows[0].current_time);
    return true;
  } catch (error) {
    console.error('[PostgreSQL] Connection failed:', error.message);
    return false;
  }
}

module.exports = {
  pool,
  testConnection
};
