// Kiểm thử tích hợp với PostgreSQL thật (Test Report v2)
// Chạy: cần CSDL đã nạp database/schema.sql + database/seed.sql, rồi `npm test`
require('dotenv').config();
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
// Giá trị mặc định khi chạy local không có file .env (CI tự đặt các biến này)
process.env.DB_HOST = process.env.DB_HOST || 'localhost';
process.env.DB_PORT = process.env.DB_PORT || '5432';
process.env.DB_USER = process.env.DB_USER || 'postgres';
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'postgres';
process.env.DB_NAME = process.env.DB_NAME || 'diet_control';

jest.mock('pdfkit', () => require('./mocks/pdfkit'));

const { app, request, createUser, findFoodId } = require('./helpers/api');
const { pool, resetDb, closeDb } = require('./helpers/db');

const auth = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  await resetDb();
});

afterAll(async () => {
  await closeDb();
  await require('../src/db/database').pool.end();
});

describe('Xác thực (FR-01a, FR-01b)', () => {
  test('TC-01-1: Đăng ký tài khoản mới → 201', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'tc01@test.vn', password: 'MatKhau123' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('tc01@test.vn');
  });

  test('TC-01-5: Đăng ký trùng email → 409 EMAIL_ALREADY_EXISTS', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'tc01@test.vn', password: 'MatKhau123' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  test('TC-01b-6: Mật khẩu lưu trong CSDL ở dạng bcrypt, không lưu mật khẩu gốc', async () => {
    const { rows } = await pool.query("SELECT password_hash FROM users WHERE email = 'tc01@test.vn'");
    expect(rows[0].password_hash.startsWith('$2')).toBe(true);
    expect(rows[0].password_hash).not.toContain('MatKhau123');
  });

  test('TC-01b-5: Đăng nhập sai mật khẩu → 401 INVALID_CREDENTIALS, không có token', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'tc01@test.vn', password: 'SaiMatKhau1' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.body.token).toBeUndefined();
  });

  test('TC-01b-1: Đăng nhập đúng → token dùng được với /api/auth/me', async () => {
    const token = await createUser('tc01@test.vn');
    const res = await request(app).get('/api/auth/me').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('tc01@test.vn');
  });

  test('TC-SEC-1: Token giả mạo → 401', async () => {
    const res = await request(app).get('/api/auth/me').set(auth('abc.def.ghi'));
    expect(res.status).toBe(401);
  });
});

describe('Tìm món (FR-07)', () => {
  let token;
  beforeAll(async () => {
    token = await createUser('tc05@test.vn');
  });

  test('TC-05-1: Tìm "phở" có "Phở bò" và "Phở gà"', async () => {
    const res = await request(app).get('/api/foods/search').query({ q: 'phở' }).set(auth(token));
    expect(res.status).toBe(200);
    const names = res.body.results.map((f) => f.name);
    expect(names).toEqual(expect.arrayContaining(['Phở bò', 'Phở gà']));
  });

  test('TC-05-2 : Tìm không dấu "pho bo" phải ra "Phở bò"', async () => {
    const res = await request(app).get('/api/foods/search').query({ q: 'pho bo' }).set(auth(token));
    expect(res.body.results.map((f) => f.name)).toContain('Phở bò');
  });

  test('TC-05-3: Giá trị dinh dưỡng trả về kiểu số, không phải chuỗi', async () => {
    const res = await request(app).get('/api/foods/search').query({ q: 'phở bò' }).set(auth(token));
    expect(typeof res.body.results[0].calories).toBe('number');
  });
});

describe('Ghi bữa ăn và tính dinh dưỡng (FR-08, FR-09)', () => {
  let tokenA;
  let tokenB;
  let mealId;
  let phoBo;

  beforeAll(async () => {
    tokenA = await createUser('nguoi.a@test.vn');
    tokenB = await createUser('nguoi.b@test.vn');
    phoBo = await findFoodId(tokenA, 'Phở bò');
    const res = await request(app).post('/api/meals').set(auth(tokenA)).send({ mealType: 'lunch', date: '2026-12-04' });
    mealId = res.body.mealId;
  });

  test('TC-09-1: Phở bò 500 g → 450 kcal (đúng seed.sql)', async () => {
    const res = await request(app).post(`/api/meals/${mealId}/items`).set(auth(tokenA)).send({ foodId: phoBo, quantity: 500, unit: 'g' });
    expect(res.status).toBe(201);
    expect(res.body.addedNutrition.calories).toBeCloseTo(450, 1);
    expect(Number(res.body.totalCalories)).toBeCloseTo(450, 1);
  });

  test('TC-09-2: Thêm Phở bò 250 g → cộng 225 kcal, tổng 675', async () => {
    const res = await request(app).post(`/api/meals/${mealId}/items`).set(auth(tokenA)).send({ foodId: phoBo, quantity: 250, unit: 'g' });
    expect(res.body.addedNutrition.calories).toBeCloseTo(225, 1);
    expect(Number(res.body.totalCalories)).toBeCloseTo(675, 1);
  });

  test('TC-08-10: Khối lượng 0 → 400', async () => {
    const res = await request(app).post(`/api/meals/${mealId}/items`).set(auth(tokenA)).send({ foodId: phoBo, quantity: 0, unit: 'g' });
    expect(res.status).toBe(400);
  });

  test('TC-08-11: Khối lượng phi lý 6000 g → 400 INVALID_QUANTITY', async () => {
    const res = await request(app).post(`/api/meals/${mealId}/items`).set(auth(tokenA)).send({ foodId: phoBo, quantity: 6000, unit: 'g' });
    expect(res.status).toBe(400);
  });

  test('TC-SEC-2: Người dùng B thêm món vào bữa ăn của A → 404, không lộ dữ liệu', async () => {
    const res = await request(app).post(`/api/meals/${mealId}/items`).set(auth(tokenB)).send({ foodId: phoBo, quantity: 100, unit: 'g' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MEAL_NOT_FOUND');
  });

  test('TC-SEC-3: Người dùng B xem bữa ăn của A → 404', async () => {
    const res = await request(app).get(`/api/meals/${mealId}`).set(auth(tokenB));
    expect(res.status).toBe(404);
  });

  test('TC-08-12: Ngày bữa ăn trả về đúng "2026-12-04", không lệch múi giờ', async () => {
    const res = await request(app).get('/api/meals').query({ date: '2026-12-04' }).set(auth(tokenA));
    expect(res.body.meals[0].date).toBe('2026-12-04');
  });
});

describe('Mục tiêu, cảnh báo, báo cáo (FR-10, FR-11, FR-12)', () => {
  let token;
  let mealId;
  let phoBo;

  beforeAll(async () => {
    token = await createUser('canh.bao@test.vn');
    phoBo = await findFoodId(token, 'Phở bò');
    await request(app).post('/api/goals').set(auth(token)).send({
      targetCalories: 500, targetCarbs: 80, targetProtein: 40, targetFat: 20, targetSugar: 30, targetSodium: 1500,
    });
    const res = await request(app).post('/api/meals').set(auth(token)).send({ mealType: 'dinner', date: '2026-12-04' });
    mealId = res.body.mealId;
    await request(app).post(`/api/meals/${mealId}/items`).set(auth(token)).send({ foodId: phoBo, quantity: 750, unit: 'g' });
  });

  test('TC-10-1: Lưu và đọc lại mục tiêu dinh dưỡng', async () => {
    const res = await request(app).get('/api/goals').set(auth(token));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toContain('500');
  });

  test('TC-11-1: Ăn 675 kcal khi mục tiêu 500 kcal → có cảnh báo vượt ngưỡng', async () => {
    const res = await request(app).get('/api/alerts').set(auth(token));
    expect(res.body.alerts.length).toBeGreaterThan(0);
  });

  test('TC-12-1: Tạo báo cáo tuần → 200, tổng calo đúng', async () => {
    const res = await request(app).post('/api/reports/generate').set(auth(token)).send({ startDate: '2026-11-28', endDate: '2026-12-04' });
    expect(res.status).toBe(200);
    expect(res.body.data.nutrition.calories).toBeCloseTo(675, 1);
  });

  test('TC-12-3: Xem lại báo cáo giữ nguyên khoảng ngày và tổng calo, không lùi một ngày khi máy chủ ở múi giờ +7', async () => {
    const created = await request(app).post('/api/reports/generate').set(auth(token)).send({ startDate: '2026-12-04', endDate: '2026-12-04' });
    const again = await request(app).get(`/api/reports/${created.body.reportId}`).set(auth(token));
    expect(again.body.startDate).toBe('2026-12-04');
    expect(again.body.endDate).toBe('2026-12-04');
    expect(again.body.data).toEqual(created.body.data);
  });

  test('TC-12-2: Tải báo cáo dạng PDF', async () => {
    const gen = await request(app).post('/api/reports/generate').set(auth(token)).send({ startDate: '2026-11-28', endDate: '2026-12-04' });
    const res = await request(app).get(gen.body.reportUrl).set(auth(token));
    expect(res.headers['content-type']).toContain('application/pdf');
  });
});
