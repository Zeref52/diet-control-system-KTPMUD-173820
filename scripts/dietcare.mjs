// Lệnh dùng chung cho cả dự án, chạy từ thư mục gốc (cần Node.js 22):
//   npm run setup   cài thư viện, tạo file .env, dựng CSDL, nạp dữ liệu mẫu
//   npm start       chạy API (3000) và giao diện (5173) cùng lúc
//   npm test        chạy test backend trên CSDL riêng diet_control_test
// Thêm "-- --no-docker" sau npm run setup nếu máy đã có PostgreSQL và tự sửa api-gateway/.env

import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..');
const API = path.join(ROOT, 'api-gateway');
const WEB = path.join(ROOT, 'frontend');
const [command, ...flags] = process.argv.slice(2);

function fail(text) {
  console.error(`\n[LỖI] ${text}`);
  process.exit(1);
}

function run(title, cmd, cwd, env) {
  console.log(`\n== ${title}`);
  const result = spawnSync(cmd, { cwd, shell: true, stdio: 'inherit', env: { ...process.env, ...env } });
  if (result.status !== 0) fail(`Bước "${title}" không chạy được.`);
}

function readEnv(file) {
  const values = {};
  if (!fs.existsSync(file)) return values;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (match) values[match[1]] = match[2];
  }
  return values;
}

// Hai file .env phải dùng chung mật khẩu CSDL, nên sinh cùng lúc để không bị lệch
function createEnvFiles() {
  const dockerEnv = path.join(ROOT, '.env');
  const apiEnv = path.join(API, '.env');
  const password = readEnv(dockerEnv).POSTGRES_PASSWORD
    || readEnv(apiEnv).DB_PASSWORD
    || randomBytes(12).toString('hex');

  if (!fs.existsSync(dockerEnv)) {
    fs.writeFileSync(dockerEnv, `POSTGRES_USER=postgres\nPOSTGRES_PASSWORD=${password}\nPOSTGRES_DB=diet_control\n`);
    console.log('Đã tạo .env');
  }
  if (!fs.existsSync(apiEnv)) {
    fs.writeFileSync(apiEnv, [
      'PORT=3000',
      'ALLOWED_ORIGINS=http://localhost:5173',
      'DB_HOST=localhost',
      'DB_PORT=5432',
      'DB_USER=postgres',
      `DB_PASSWORD=${password}`,
      'DB_NAME=diet_control',
      `JWT_SECRET=${randomBytes(32).toString('hex')}`,
      ''
    ].join('\n'));
    console.log('Đã tạo api-gateway/.env');
  }
}

function setup() {
  createEnvFiles();
  run('Cài thư viện backend', 'npm ci', API);
  run('Cài thư viện giao diện', 'npm ci', WEB);
  if (!flags.includes('--no-docker')) {
    run('Dựng PostgreSQL bằng Docker', 'docker compose up -d --wait', ROOT);
  }
  run('Tạo bảng và nạp dữ liệu mẫu', 'node src/db/migrate.js', API);
  console.log('\nXong. Chạy ứng dụng bằng: npm start');
}

function start() {
  if (!fs.existsSync(path.join(API, '.env')) || !fs.existsSync(path.join(WEB, 'node_modules'))) {
    fail('Chưa cài đặt. Chạy "npm run setup" trước.');
  }
  const children = [
    spawn(process.execPath, ['src/index.js'], { cwd: API, stdio: 'inherit' }),
    spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5173', '--strictPort'], { cwd: WEB, stdio: 'inherit' })
  ];
  let stopping = false;
  const stop = (code) => {
    if (stopping) return;
    stopping = true;
    children.forEach((child) => child.kill());
    process.exitCode = code;
  };
  children.forEach((child) => child.on('exit', (code) => stop(code ?? 0)));
  process.on('SIGINT', () => stop(0));
  process.on('SIGTERM', () => stop(0));
  console.log('Giao diện: http://localhost:5173   API: http://localhost:3000/health   (Ctrl+C để dừng)');
}

// Test xóa dữ liệu người dùng nên luôn dùng CSDL riêng, không đụng tới CSDL đang chạy thử
async function test() {
  if (!fs.existsSync(path.join(API, 'node_modules'))) fail('Chưa cài đặt. Chạy "npm run setup" trước.');
  const env = { ...readEnv(path.join(API, '.env')), ...process.env, DB_NAME: 'diet_control_test' };
  const { Client } = createRequire(path.join(API, 'package.json'))('pg');
  const client = new Client({
    host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PASSWORD, database: 'postgres'
  });
  try {
    await client.connect();
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = 'diet_control_test'");
    if (!rowCount) await client.query("CREATE DATABASE diet_control_test TEMPLATE template0 ENCODING 'UTF8'");
    await client.end();
  } catch (error) {
    fail(`Không kết nối được PostgreSQL: ${error.message}`);
  }
  run('Chạy test backend', 'npm test', API, { ...env, TZ: 'Asia/Ho_Chi_Minh' });
}

const commands = { setup, start, test };
if (!commands[command]) fail('Dùng: npm run setup | npm start | npm test');
await commands[command]();
