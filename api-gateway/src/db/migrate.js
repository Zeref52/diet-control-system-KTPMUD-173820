'use strict';

/**
 * Tự khởi tạo CSDL khi server khởi động (dùng cho Neon / Vercel):
 * 1. Chạy database/schema.sql (mọi lệnh đều IF NOT EXISTS nên chạy lại không sao).
 * 2. Nạp database/seed.sql nếu bảng foods đang trống.
 * 3. Sinh khẩu phần (food_portions) cho món chưa có.
 *
 * Chạy tay: npm run db:setup
 */

const fs = require('fs');
const path = require('path');
const { pool } = require('./database');
const { seedPortions } = require('./portions');

const DB_DIR = path.join(__dirname, '../../../database');

let readyPromise = null;

function readSql(file) {
  return fs.readFileSync(path.join(DB_DIR, file), 'utf8')
    .replace(/^﻿/, '')
    .replace(/^```(sql)?\s*$/gm, '');
}

async function migrate({ log = console.log } = {}) {
  const client = await pool.connect();
  try {
    // Khóa để nhiều instance không chạy cùng lúc
    await client.query('SELECT pg_advisory_lock(727001)');

    await client.query(readSql('schema.sql'));

    const { rows } = await client.query('SELECT COUNT(*)::int AS n FROM foods');
    if (rows[0].n === 0) {
      await client.query(readSql('seed.sql'));
      log('[DB] Đã nạp dữ liệu món ăn mẫu');
    }

    const added = await seedPortions(client);
    if (added > 0) log(`[DB] Đã tạo khẩu phần cho ${added} món`);

    await client.query('SELECT pg_advisory_unlock(727001)');
  } finally {
    client.release();
  }
}

/**
 * Gọi một lần cho mỗi tiến trình. Nếu lỗi sẽ cho phép thử lại ở request sau.
 */
function ensureDatabase() {
  if (process.env.SKIP_DB_MIGRATE === '1') return Promise.resolve();
  if (!readyPromise) {
    readyPromise = migrate().catch((error) => {
      readyPromise = null;
      throw error;
    });
  }
  return readyPromise;
}

if (require.main === module) {
  migrate()
    .then(() => {
      console.log('[DB] Khởi tạo CSDL xong');
      return pool.end();
    })
    .catch((error) => {
      console.error('[DB] Lỗi khởi tạo:', error.message);
      process.exit(1);
    });
}

module.exports = { migrate, ensureDatabase };
