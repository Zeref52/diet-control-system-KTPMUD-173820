// Đo thời gian phản hồi của bản đang chạy, gọi tuần tự từ máy người đo.
// Dùng: node scripts/do-toc-do.mjs https://dietcare-n05.vercel.app [số lần, mặc định 30]
// Kết quả in ra dạng bảng Markdown và lưu vào ket-qua-do-toc-do.md ở thư mục đang đứng.

import fs from 'node:fs';
import os from 'node:os';

const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const N = Number(process.argv[3] || 30);
const EMAIL = process.env.DEMO_EMAIL || 'demo.n05@dietcare.test';
const PASSWORD = process.env.DEMO_PASSWORD || 'DemoN05@2026';

async function timed(method, path, { token, body } = {}) {
  const started = performance.now();
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  return { ms: performance.now() - started, status: res.status, text };
}

const percentile = (values, p) => values[Math.min(values.length - 1, Math.ceil(values.length * p) - 1)];
const startedAt = new Date();

const first = await timed('GET', '/api/warmup');
const login = await timed('POST', '/api/auth/login', { body: { email: EMAIL, password: PASSWORD } });
if (login.status !== 200) {
  console.error('Không đăng nhập được tài khoản demo:', login.status);
  process.exit(1);
}
const { token } = JSON.parse(login.text);
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

const targets = [
  ['Kiểm tra trạng thái', 'GET', '/health', {}],
  ['Trang chủ (HTML)', 'GET', '/', {}],
  ['Tìm món "pho bo"', 'GET', '/api/foods/search?q=pho%20bo', { token }],
  ['Nhật ký trong ngày', 'GET', `/api/diary?date=${today}`, { token }],
  ['Kế hoạch và BMI', 'GET', '/api/health', { token }],
  ['Gợi ý "Hôm nay ăn gì"', 'GET', `/api/recommendations/meals?date=${today}&mealType=lunch`, { token }]
];

const lines = [
  '# Kết quả đo tốc độ bản đang chạy',
  '',
  `- Địa chỉ: ${BASE}`,
  `- Thời điểm bắt đầu: ${startedAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} (giờ Việt Nam)`,
  `- Máy đo: ${os.platform()}, Node.js ${process.version}`,
  `- Cách đo: ${N} lần mỗi địa chỉ, gọi tuần tự, tính từ lúc gửi tới lúc nhận xong nội dung (gồm cả thời gian mạng)`,
  `- Lần gọi đầu tiên (/api/warmup): ${Math.round(first.ms)} ms, mã ${first.status}; đăng nhập: ${Math.round(login.ms)} ms`,
  '',
  '| Thao tác | Số lần | Lỗi | Trung vị (ms) | p95 (ms) | Lớn nhất (ms) |',
  '|---|---:|---:|---:|---:|---:|'
];

for (const [label, method, path, options] of targets) {
  const samples = [];
  let errors = 0;
  for (let i = 0; i < N; i += 1) {
    const result = await timed(method, path, options);
    samples.push(result.ms);
    if (result.status !== 200) errors += 1;
  }
  samples.sort((a, b) => a - b);
  lines.push(`| ${label} | ${N} | ${errors} | ${Math.round(percentile(samples, 0.5))} | ${Math.round(percentile(samples, 0.95))} | ${Math.round(samples.at(-1))} |`);
}

const output = `${lines.join('\n')}\n`;
fs.writeFileSync('ket-qua-do-toc-do.md', output);
console.log(output);
