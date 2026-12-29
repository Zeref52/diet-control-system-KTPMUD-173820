// Kiểm tra quyền ở phía máy chủ: người dùng B không đọc, sửa, xóa được dữ liệu của người dùng A
jest.mock('pdfkit', () => require('./mocks/pdfkit'));

const { app, request, createUser, findFoodId } = require('./helpers/api');
const { pool, resetDb, closeDb } = require('./helpers/db');

const DATE = '2026-12-10';
let tokenA;
let tokenB;
const as = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  await resetDb();
  tokenA = await createUser('chu-du-lieu@example.com');
  tokenB = await createUser('nguoi-khac@example.com');
});

afterAll(async () => {
  await resetDb();
  await closeDb();
});

describe('Phân quyền dữ liệu giữa các tài khoản', () => {
  test('TC-ISO-1: mọi nhóm API cần đăng nhập đều trả 401 khi không có token', async () => {
    const paths = ['/api/meals', '/api/diary', '/api/goals', '/api/health', '/api/plans',
      '/api/recommendations/meals', '/api/alerts', '/api/profile', '/api/auth/me'];
    for (const path of paths) {
      const res = await request(app).get(path);
      expect([path, res.status]).toEqual([path, 401]);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  test('TC-ISO-2: B không xem, không tải được PDF báo cáo của A', async () => {
    const created = await request(app).post('/api/reports/generate').set(as(tokenA))
      .send({ startDate: DATE, endDate: DATE });
    const { reportId } = created.body;
    expect((await request(app).get(`/api/reports/${reportId}`).set(as(tokenA))).status).toBe(200);
    expect((await request(app).get(`/api/reports/${reportId}`).set(as(tokenB))).status).toBe(404);
    expect((await request(app).get(`/api/reports/${reportId}/pdf`).set(as(tokenB))).status).toBe(404);
  });

  test('TC-ISO-3: B không đánh dấu, không xóa được thói quen của A', async () => {
    const created = await request(app).post('/api/plans').set(as(tokenA))
      .send({ type: 'balanced', title: 'Cân bằng', description: 'Đủ nhóm chất', duration: 7, startDate: DATE });
    const { planId } = created.body.plan;
    expect((await request(app).post(`/api/plans/${planId}/logs`).set(as(tokenB)).send({ completedDate: DATE })).status).toBe(404);
    expect((await request(app).delete(`/api/plans/${planId}`).set(as(tokenB))).status).toBe(404);
    expect((await request(app).get('/api/plans').set(as(tokenB))).body.plan).toBeNull();
    expect((await request(app).get('/api/plans').set(as(tokenA))).body.plan.planId).toBe(planId);
  });

  test('TC-ISO-4: B không thấy, không đánh dấu được cảnh báo của A', async () => {
    const { rows } = await pool.query(
      `INSERT INTO alerts (user_id, type, title, message)
       SELECT user_id, 'over_calories', 'Vượt calo', 'Hôm nay vượt 200 kcal' FROM users WHERE email = 'chu-du-lieu@example.com'
       RETURNING alert_id`
    );
    const id = rows[0].alert_id;
    expect((await request(app).get('/api/alerts').set(as(tokenB))).body.alerts).toEqual([]);
    expect((await request(app).put(`/api/alerts/${id}/read`).set(as(tokenB))).status).toBe(404);
    expect((await request(app).put(`/api/alerts/${id}/read`).set(as(tokenA))).status).toBe(200);
  });

  test('TC-ISO-5: nhật ký của A không lẫn sang B', async () => {
    const foodId = await findFoodId(tokenA, 'Phở bò');
    const day = await request(app).get('/api/diary').query({ date: DATE }).set(as(tokenA));
    const slot = day.body.meals[0].key;
    const added = await request(app).post('/api/diary/items').set(as(tokenA)).send({ date: DATE, slot, foodId, grams: 500 });
    expect(added.status).toBeLessThan(300);
    expect((await request(app).get('/api/diary').query({ date: DATE }).set(as(tokenA))).body.totals.calories).toBe(450);
    expect((await request(app).get('/api/diary').query({ date: DATE }).set(as(tokenB))).body.totals.calories).toBe(0);
  });

  test('TC-ISO-6: không tự nâng quyền admin khi đăng ký', async () => {
    await request(app).post('/api/auth/register')
      .send({ email: 'muon-lam-admin@example.com', password: 'MatKhau123', role: 'admin' });
    const { rows } = await pool.query("SELECT role FROM users WHERE email = 'muon-lam-admin@example.com'");
    expect(rows[0].role).toBe('user');
  });
});
