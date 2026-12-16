'use strict';

/**
 * Tự khởi tạo CSDL khi server khởi động (dùng cho Neon / Vercel):
 * 1. Chạy database/schema.sql (mọi lệnh đều IF NOT EXISTS nên chạy lại không sao).
 * 2. Nạp database/seed.sql nếu bảng foods đang trống.
 * 3. Thêm thành phần món (mì gói, trứng, bánh phở...) và món ghép còn thiếu.
 * 4. Sinh khẩu phần (food_portions) cho món chưa có.
 * 5. Gắn thành phần cho các món (food_components).
 *
 * Chạy tay: npm run db:setup
 */

const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const { pool } = require('./database');
const { seedPortions } = require('./portions');
const { seedIngredients, seedComponents } = require('./ingredients');

const DB_DIR = path.join(__dirname, '../../../database');

let readyPromise = null;

function readSql(file) {
  return fs.readFileSync(path.join(DB_DIR, file), 'utf8')
    .replace(/^﻿/, '')
    .replace(/^```(sql)?\s*$/gm, '');
}

function schemaHash() {
  return crypto.createHash('sha1')
    .update(readSql('schema.sql'))
    .update('portions-v1+ingredients-v1')
    .digest('hex');
}

/**
 * Kiểm tra nhanh: nếu CSDL đã chạy đúng phiên bản schema này thì bỏ qua,
 * tránh chạy lại toàn bộ schema.sql ở mỗi lần máy chủ khởi động (làm chậm request đầu).
 */
async function isUpToDate(client, hash) {
  try {
    const { rows } = await client.query(
      `SELECT value FROM app_meta WHERE key = 'schema_hash'`
    );
    return rows.length > 0 && rows[0].value === hash;
  } catch {
    return false; // chưa có bảng app_meta
  }
}

async function migrate({ log = console.log, force = false } = {}) {
  const hash = schemaHash();
  const client = await pool.connect();
  try {
    if (!force && await isUpToDate(client, hash)) return;

    // Khóa để nhiều instance không chạy cùng lúc
    await client.query('SELECT pg_advisory_lock(727001)');

    await client.query(readSql('schema.sql'));

    const { rows } = await client.query('SELECT COUNT(*)::int AS n FROM foods');
    if (rows[0].n === 0) {
      await client.query(readSql('seed.sql'));
      log('[DB] Đã nạp dữ liệu món ăn mẫu');
    }

    const ingredients = await seedIngredients(client);
    if (ingredients > 0) log(`[DB] Đã thêm ${ingredients} thành phần / món ghép`);

    const added = await seedPortions(client);
    if (added > 0) log(`[DB] Đã tạo khẩu phần cho ${added} món`);

    const composed = await seedComponents(client);
    if (composed > 0) log(`[DB] Đã gắn thành phần cho ${composed} món`);

    await client.query(
      `CREATE TABLE IF NOT EXISTS app_meta (key VARCHAR(50) PRIMARY KEY, value TEXT NOT NULL)`
    );
    await client.query(
      `INSERT INTO app_meta (key, value) VALUES ('schema_hash', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [hash]
    );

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
  migrate({ force: true })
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
