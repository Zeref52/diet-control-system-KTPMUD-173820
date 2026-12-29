// Test tích hợp cho các phần còn thiếu: đăng ký có họ tên, hồ sơ, thói quen ăn uống,
// gợi ý "Hôm nay ăn gì", danh sách món, cảnh báo, đổi mật khẩu, xóa tài khoản
jest.mock('pdfkit', () => require('./mocks/pdfkit'));

const { app, request, createUser } = require('./helpers/api');
const { pool, resetDb, closeDb } = require('./helpers/db');

const DATE = '2026-12-10';

beforeAll(async () => {
  await resetDb();
});

afterAll(async () => {
  await resetDb();
  await closeDb();
});

describe('Đăng ký và tài khoản', () => {
  test('TC-ACC-1: đăng ký lưu họ và tên', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ email: 'hoten@example.com', password: 'MatKhau123', firstName: ' Nguyễn ', lastName: 'An' });
    expect(res.status).toBe(201);
    const { rows } = await pool.query(`SELECT first_name, last_name FROM users WHERE email = 'hoten@example.com'`);
    expect(rows[0]).toEqual({ first_name: 'Nguyễn', last_name: 'An' });
  });

  test('TC-ACC-2: email sai, mật khẩu ngắn, email trùng', async () => {
    expect((await request(app).post('/api/auth/register').send({ email: 'abc', password: 'MatKhau123' })).status).toBe(400);
    expect((await request(app).post('/api/auth/register').send({ email: 'x@example.com', password: '123' })).status).toBe(400);
    expect((await request(app).post('/api/auth/register').send({ email: 'hoten@example.com', password: 'MatKhau123' })).status).toBe(409);
  });

  test('TC-ACC-3: đăng nhập sai mật khẩu và email không tồn tại', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: 'hoten@example.com', password: 'SaiMatKhau1' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'khongco@example.com', password: 'MatKhau123' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({})).status).toBe(400);
  });

  test('TC-ACC-3b: ghi nhớ đăng nhập giữ phiên 7 ngày, không ghi nhớ thì 24 giờ', async () => {
    const jwt = require('jsonwebtoken');
    const ttl = (token) => { const p = jwt.decode(token); return p.exp - p.iat; };
    const keep = await request(app).post('/api/auth/login')
      .send({ email: 'hoten@example.com', password: 'MatKhau123', remember: true });
    expect(keep.status).toBe(200);
    expect(ttl(keep.body.token)).toBe(7 * 24 * 3600);
    const once = await request(app).post('/api/auth/login')
      .send({ email: 'hoten@example.com', password: 'MatKhau123' });
    expect(ttl(once.body.token)).toBe(24 * 3600);
  });

  test('TC-ACC-3c: /api/warmup đánh thức CSDL', async () => {
    const res = await request(app).get('/api/warmup');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
  });

  test('TC-ACC-4: đổi mật khẩu, token cũ bị thu hồi, đăng nhập bằng mật khẩu mới', async () => {
    const token = await createUser('doimk@example.com');
    const bad = await request(app).post('/api/auth/change-password').set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'SaiMatKhau1', newPassword: 'MatKhauMoi456', confirmPassword: 'MatKhauMoi456' });
    expect(bad.status).toBe(401);

    const ok = await request(app).post('/api/auth/change-password').set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'MatKhau123', newPassword: 'MatKhauMoi456', confirmPassword: 'MatKhauMoi456' });
    expect(ok.status).toBe(200);

    const old = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(old.status).toBe(401);

    const login = await request(app).post('/api/auth/login').send({ email: 'doimk@example.com', password: 'MatKhauMoi456' });
    expect(login.status).toBe(200);
  });

  test('TC-ACC-5: đăng xuất mọi thiết bị', async () => {
    const token = await createUser('dangxuat@example.com');
    const res = await request(app).post('/api/auth/logout-all').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect((await request(app).get('/api/profile').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  test('TC-ACC-6: xóa tài khoản cần đúng mật khẩu', async () => {
    const token = await createUser('xoatk@example.com');
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).delete('/api/auth/delete-account').set(auth).send({ password: 'SaiMatKhau1' })).status).toBe(401);
    expect((await request(app).delete('/api/auth/delete-account').set(auth).send({ password: 'MatKhau123' })).status).toBe(200);
    const { rows } = await pool.query(`SELECT 1 FROM users WHERE email = 'xoatk@example.com'`);
    expect(rows).toHaveLength(0);
  });
});

describe('Hồ sơ /api/profile', () => {
  let token;
  beforeAll(async () => {
    token = await createUser('hoso@example.com');
  });

  test('TC-PRO-1: xem hồ sơ trống', async () => {
    const res = await request(app).get('/api/profile').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toMatch(/hoso@example.com/);
  });

  test('TC-PRO-2: cập nhật hồ sơ hợp lệ', async () => {
    const res = await request(app).post('/api/profile').set('Authorization', `Bearer ${token}`).send({
      email: 'hoso@example.com', firstName: 'Lan', lastName: 'Trần', phone: '0912345678',
      age: 22, gender: 'female', height: 158, weight: 50, activityLevel: 'light',
      medicalConditions: ['Dạ dày'], allergies: ['Tôm']
    });
    expect(res.status).toBe(200);
    const again = await request(app).get('/api/profile').set('Authorization', `Bearer ${token}`);
    expect(JSON.stringify(again.body)).toMatch(/Lan/);
    expect(JSON.stringify(again.body)).toMatch(/Tôm/);
  });

  test('TC-PRO-3: dữ liệu hồ sơ sai -> 400', async () => {
    const base = { email: 'hoso@example.com' };
    const cases = [
      { email: 'sai' },
      { ...base, phone: '12ab' },
      { ...base, age: 200 },
      { ...base, gender: 'x' },
      { ...base, height: -5 },
      { ...base, activityLevel: 'lazy' }
    ];
    for (const body of cases) {
      const res = await request(app).post('/api/profile').set('Authorization', `Bearer ${token}`).send(body);
      expect(res.status).toBe(400);
    }
  });

  test('TC-PRO-4: chưa đăng nhập -> 401', async () => {
    expect((await request(app).get('/api/profile')).status).toBe(401);
  });
});

describe('Thói quen ăn uống /api/plans', () => {
  let token;
  let planId;
  beforeAll(async () => {
    token = await createUser('thoiquen@example.com');
  });
  const auth = () => ({ Authorization: `Bearer ${token}` });

  test('TC-PLN-1: chưa có thói quen', async () => {
    const res = await request(app).get('/api/plans').set(auth());
    expect(res.status).toBe(200);
  });

  test('TC-PLN-2: tạo thói quen hợp lệ', async () => {
    const res = await request(app).post('/api/plans').set(auth())
      .send({ type: 'vegetables', title: 'Thêm rau', description: 'Mỗi bữa có rau', duration: 14, startDate: DATE });
    expect(res.status).toBe(200);
    planId = res.body.plan.planId;
    expect(planId).toBeTruthy();
  });

  test('TC-PLN-6: ngày bắt đầu trả về dạng YYYY-MM-DD (lỗi "Ngày NaN" ở trang Thói quen)', async () => {
    const created = await request(app).post('/api/plans').set(auth())
      .send({ type: 'vegetables', title: 'Thêm rau', description: 'Mỗi bữa có rau', duration: 14, startDate: DATE });
    expect(created.body.plan.startDate).toBe(DATE);
    const list = await request(app).get('/api/plans').set(auth());
    expect(list.body.plan.startDate).toBe(DATE);
  });

  test('TC-PLN-3: dữ liệu sai -> 400', async () => {
    const bad = [
      { type: 'abc', title: 'a', description: 'b', duration: 7, startDate: DATE },
      { type: 'custom', title: '', description: 'b', duration: 7, startDate: DATE },
      { type: 'custom', title: 'a', description: 'b', duration: 0, startDate: DATE },
      { type: 'custom', title: 'a', description: 'b', duration: 7, startDate: '2026-02-30' }
    ];
    for (const body of bad) {
      expect((await request(app).post('/api/plans').set(auth()).send(body)).status).toBe(400);
    }
  });

  test('TC-PLN-4: đánh dấu và bỏ đánh dấu ngày hoàn thành', async () => {
    const add = await request(app).post(`/api/plans/${planId}/logs`).set(auth()).send({ completedDate: DATE });
    expect([200, 201]).toContain(add.status);
    const list = await request(app).get('/api/plans').set(auth());
    expect(JSON.stringify(list.body)).toMatch(/2026-12-10/);

    const bad = await request(app).post(`/api/plans/${planId}/logs`).set(auth()).send({ completedDate: 'hom nay' });
    expect(bad.status).toBe(400);

    const del = await request(app).delete(`/api/plans/${planId}/logs/${DATE}`).set(auth());
    expect(del.status).toBe(200);
  });

  test('TC-PLN-5: xóa thói quen', async () => {
    const res = await request(app).delete(`/api/plans/${planId}`).set(auth());
    expect(res.status).toBe(200);
  });
});

describe('Hôm nay ăn gì, danh sách món, cảnh báo', () => {
  let token;
  beforeAll(async () => {
    token = await createUser('goiy@example.com');
    await request(app).put('/api/health/plan').set('Authorization', `Bearer ${token}`)
      .send({ age: 21, gender: 'male', height: 170, weight: 78, activityLevel: 'light', today: DATE });
  });
  const auth = () => ({ Authorization: `Bearer ${token}` });

  test('TC-REC-1: gợi ý bữa trưa theo calo còn lại', async () => {
    const res = await request(app).get('/api/recommendations/meals').query({ date: DATE, mealType: 'lunch', limit: 5 }).set(auth());
    expect(res.status).toBe(200);
    const list = res.body.recommendations || res.body.results || [];
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(5);
  });

  test('TC-REC-2: tham số sai -> 400', async () => {
    expect((await request(app).get('/api/recommendations/meals').query({ date: 'x', mealType: 'lunch' }).set(auth())).status).toBe(400);
    expect((await request(app).get('/api/recommendations/meals').query({ date: DATE, mealType: 'brunch' }).set(auth())).status).toBe(400);
  });

  test('TC-FOOD-1: danh sách món có phân trang và tìm không dấu', async () => {
    const res = await request(app).get('/api/foods').query({ page: 1, limit: 10 });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toMatch(/150/);
    const search = await request(app).get('/api/foods').query({ q: 'bun bo' });
    expect(JSON.stringify(search.body)).toMatch(/Bún bò Huế/);
    expect((await request(app).get('/api/foods').query({ page: 0 })).status).toBe(400);
    expect((await request(app).get('/api/foods').query({ limit: 500 })).status).toBe(400);
  });

  test('TC-FOOD-2: tìm "com" ưu tiên Cơm trắng', async () => {
    const res = await request(app).get('/api/foods/search').query({ q: 'com' }).set(auth());
    expect(res.body.results[0].name).toBe('Cơm trắng');
  });

  test('TC-FOOD-3: xem chi tiết món', async () => {
    const s = await request(app).get('/api/foods/search').query({ q: 'Phở bò' }).set(auth());
    const id = s.body.results[0].foodId;
    const res = await request(app).get(`/api/foods/${id}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toMatch(/Phở bò/);
    expect((await request(app).get('/api/foods/00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });

  test('TC-ALT-1: cảnh báo vượt chỉ tiêu và đánh dấu đã đọc', async () => {
    const s = await request(app).get('/api/foods/search').query({ q: 'Phở bò' }).set(auth());
    const id = s.body.results[0].foodId;
    for (let i = 0; i < 6; i += 1) {
      await request(app).post('/api/diary/items').set(auth()).send({ date: DATE, slot: 'dinner', foodId: id });
    }
    const res = await request(app).get('/api/alerts').set(auth());
    expect(res.status).toBe(200);
    const list = res.body.alerts || res.body;
    expect(list.length).toBeGreaterThan(0);
    const alertId = list[0].alertId || list[0].alert_id || list[0].id;
    const read = await request(app).put(`/api/alerts/${alertId}/read`).set(auth());
    expect(read.status).toBe(200);
  });

  test('TC-ALT-2: ghi thêm món sau khi đã vượt -> cập nhật cảnh báo cũ, không sinh cảnh báo trùng', async () => {
    const s = await request(app).get('/api/foods/search').query({ q: 'Phở bò' }).set(auth());
    const id = s.body.results[0].foodId;
    const add = () => request(app).post('/api/diary/items').set(auth()).send({ date: DATE, slot: 'dinner', foodId: id });
    const calorieAlerts = async () => {
      const res = await request(app).get('/api/alerts').set(auth());
      return (res.body.alerts || res.body).filter((a) => a.title === 'Vượt mục tiêu Calo' && a.message.startsWith(`Ngày ${DATE}:`));
    };

    await add();
    const before = await calorieAlerts();
    await add();
    const after = await calorieAlerts();

    expect(before).toHaveLength(1);
    expect(after).toHaveLength(1);
    expect(after[0].message).not.toBe(before[0].message);
  });
});
