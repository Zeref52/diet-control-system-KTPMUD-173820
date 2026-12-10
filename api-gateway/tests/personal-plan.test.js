// Test tích hợp cho kế hoạch cá nhân (BMI, lịch ăn) và nhật ký ăn theo khung giờ
jest.mock('pdfkit', () => require('./mocks/pdfkit'));
const { app, request, createUser, findFoodId } = require('./helpers/api');
const { pool, resetDb, closeDb } = require('./helpers/db');

let token;
const auth = () => ({ Authorization: `Bearer ${token}` });
const DATE = '2026-12-10';
const YESTERDAY = '2026-12-09';

beforeAll(async () => {
  await resetDb();
  token = await createUser('plan_tester@example.com');
});

afterAll(async () => {
  await resetDb();
  await closeDb();
});

describe('Kế hoạch cá nhân /api/health', () => {
  test('TC-H-1: chưa nhập hồ sơ -> configured=false, liệt kê trường thiếu', async () => {
    const res = await request(app).get('/api/health').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.configured).toBe(false);
    expect(res.body.missing).toEqual(expect.arrayContaining(['age', 'height', 'weight', 'gender']));
    expect(res.body.options.chronotypes.length).toBe(4);
  });

  test('TC-H-2: xem trước kế hoạch, không lưu', async () => {
    const res = await request(app).post('/api/health/preview').set(auth())
      .send({ age: 21, gender: 'male', height: 170, weight: 78, activityLevel: 'light', chronotype: 'night_owl' });
    expect(res.status).toBe(200);
    expect(res.body.plan.bmi).toBe(27);
    expect(res.body.plan.goalType).toBe('lose');
    expect(res.body.plan.schedule).toHaveLength(4);

    const again = await request(app).get('/api/health').set(auth());
    expect(again.body.configured).toBe(false);
  });

  test('TC-H-3: đầu vào sai -> 400 tiếng Việt', async () => {
    const res = await request(app).post('/api/health/preview').set(auth())
      .send({ age: 21, gender: 'male', height: 17, weight: 78 });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Chiều cao/);

    const res2 = await request(app).post('/api/health/preview').set(auth())
      .send({ age: 21, gender: 'male', height: 170, weight: 78, chronotype: 'abc' });
    expect(res2.status).toBe(400);

    const res3 = await request(app).post('/api/health/preview').set(auth()).send({ age: 21 });
    expect(res3.status).toBe(400);
    expect(res3.body.error.code).toBe('MISSING_FIELDS');
  });

  test('TC-H-4: lưu kế hoạch -> cập nhật chỉ tiêu calo (goals) và cân nặng', async () => {
    const res = await request(app).put('/api/health/plan').set(auth())
      .send({ age: 21, gender: 'male', height: 170, weight: 78, activityLevel: 'light', chronotype: 'office', weeklyRate: 0.5, today: DATE });
    expect(res.status).toBe(200);
    expect(res.body.configured).toBe(true);
    const plan = res.body.plan;

    const goals = await request(app).get('/api/goals').set(auth());
    expect(goals.body.targetCalories).toBe(plan.dailyCalories);
    expect(goals.body.targetProtein).toBe(plan.macros.protein);

    const health = await request(app).get('/api/health').set(auth());
    expect(health.body.configured).toBe(true);
    expect(health.body.weights).toEqual([{ date: DATE, weight: 78 }]);
  });

  test('TC-H-5: lịch ăn tự chọn 5 bữa được lưu và dùng cho nhật ký', async () => {
    const schedule = [
      { key: 'breakfast', label: 'Sáng', time: '07:00', share: 0.25, mealType: 'breakfast' },
      { key: 'snack_am', label: 'Phụ sáng', time: '09:30', share: 0.05, mealType: 'snack' },
      { key: 'lunch', label: 'Trưa', time: '12:00', share: 0.35, mealType: 'lunch' },
      { key: 'snack_pm', label: 'Phụ chiều', time: '16:00', share: 0.05, mealType: 'snack' },
      { key: 'dinner', label: 'Tối', time: '19:00', share: 0.3, mealType: 'dinner' }
    ];
    const res = await request(app).put('/api/health/plan').set(auth()).send({ schedule, today: DATE });
    expect(res.status).toBe(200);
    expect(res.body.plan.schedule).toHaveLength(5);

    const bad = await request(app).put('/api/health/plan').set(auth()).send({ schedule: [{ label: 'X', time: '7h' }] });
    expect(bad.status).toBe(400);
  });

  test('TC-H-6: ghi cân nặng', async () => {
    const res = await request(app).post('/api/health/weight').set(auth()).send({ weight: 77.4, date: '2026-12-11' });
    expect(res.status).toBe(201);
    expect(res.body.weights).toHaveLength(2);
    const bad = await request(app).post('/api/health/weight').set(auth()).send({ weight: 5 });
    expect(bad.status).toBe(400);
  });
});

describe('Nhật ký ăn theo khung giờ /api/diary', () => {
  let phoId;
  let comId;

  beforeAll(async () => {
    phoId = await findFoodId(token, 'Phở bò');
    comId = await findFoodId(token, 'Cơm trắng');
  });

  test('TC-D-1: tìm món trả kèm khẩu phần (bát, ½ bát...)', async () => {
    const res = await request(app).get('/api/foods/search').query({ q: 'pho bo' }).set(auth());
    expect(res.status).toBe(200);
    const pho = res.body.results.find((f) => f.name === 'Phở bò');
    expect(pho.portions.map((p) => p.unitName)).toEqual(['½ bát', '1 bát', '1 bát lớn']);
    expect(res.body.results[0].name.startsWith('Phở')).toBe(true);
  });

  test('TC-D-2: ngày trống -> đủ các bữa theo lịch, chọn bữa theo giờ', async () => {
    const res = await request(app).get('/api/diary').query({ date: DATE, time: '11:50' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.meals).toHaveLength(5);
    expect(res.body.currentSlot).toBe('lunch');
    expect(res.body.totals.calories).toBe(0);
    expect(res.body.remaining).toBe(res.body.goals.calories);
  });

  test('TC-D-3: thêm 1 bát phở bằng 1 lần gọi (tự tạo bữa)', async () => {
    const res = await request(app).post('/api/diary/items').set(auth())
      .send({ date: DATE, slot: 'breakfast', foodId: phoId });
    expect(res.status).toBe(201);
    const breakfast = res.body.day.meals.find((m) => m.key === 'breakfast');
    expect(breakfast.items[0]).toMatchObject({ name: 'Phở bò', portionLabel: '1 bát', calories: 450 });
    expect(res.body.day.totals.calories).toBe(450);
  });

  test('TC-D-4: thêm 1,5 x ½ bát cơm và nhập gram tay', async () => {
    const search = await request(app).get('/api/foods/search').query({ q: 'Cơm trắng' }).set(auth());
    const half = search.body.results.find((f) => f.name === 'Cơm trắng').portions.find((p) => p.unitName === '½ bát');

    const res = await request(app).post('/api/diary/items').set(auth())
      .send({ date: DATE, slot: 'lunch', foodId: comId, portionId: half.portionId, servings: 1.5 });
    expect(res.status).toBe(201);
    const lunch = res.body.day.meals.find((m) => m.key === 'lunch');
    expect(lunch.items[0]).toMatchObject({ portionLabel: '1,5 x ½ bát', grams: 150, calories: 195 });

    const res2 = await request(app).post('/api/diary/items').set(auth())
      .send({ date: DATE, slot: 'dinner', foodId: comId, grams: 120 });
    expect(res2.status).toBe(201);
    expect(res2.body.day.meals.find((m) => m.key === 'dinner').items[0].portionLabel).toBe('120 g');
  });

  test('TC-D-5: dữ liệu sai -> 400', async () => {
    const cases = [
      { date: '2026-13-01', slot: 'lunch', foodId: phoId },
      { date: DATE, slot: 'khong_co', foodId: phoId },
      { date: DATE, slot: 'lunch', foodId: 'abc' },
      { date: DATE, slot: 'lunch', foodId: phoId, servings: 0 },
      { date: DATE, slot: 'lunch', foodId: phoId, grams: 5000 },
      { date: DATE, slot: 'lunch', foodId: phoId, portionId: '00000000-0000-4000-8000-000000000000' }
    ];
    for (const body of cases) {
      const res = await request(app).post('/api/diary/items').set(auth()).send(body);
      expect(res.status).toBe(400);
    }
  });

  test('TC-D-6: món gần đây ưu tiên theo bữa', async () => {
    const res = await request(app).get('/api/diary/recent').query({ slot: 'breakfast' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.results[0].name).toBe('Phở bò');
    expect(res.body.results[0].lastPortion).toBe('1 bát');
    expect(Array.isArray(res.body.suggested)).toBe(true);
  });

  test('TC-D-7: lặp lại bữa sáng sang hôm sau', async () => {
    const res = await request(app).post('/api/diary/copy').set(auth())
      .send({ fromDate: DATE, toDate: '2026-12-11', slot: 'breakfast' });
    expect(res.status).toBe(201);
    expect(res.body.day.totals.calories).toBe(450);

    const empty = await request(app).post('/api/diary/copy').set(auth())
      .send({ fromDate: YESTERDAY, toDate: DATE });
    expect(empty.status).toBe(400);
  });

  test('TC-D-8: xóa món, tổng calo cập nhật', async () => {
    const day = await request(app).get('/api/diary').query({ date: DATE }).set(auth());
    const item = day.body.meals.find((m) => m.key === 'dinner').items[0];
    const res = await request(app).delete(`/api/diary/items/${item.itemId}`).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.day.totals.calories).toBe(645);

    const again = await request(app).delete(`/api/diary/items/${item.itemId}`).set(auth());
    expect(again.status).toBe(404);
  });

  test('TC-D-9: người khác không xóa được món của mình', async () => {
    const other = await createUser('plan_other@example.com');
    const day = await request(app).get('/api/diary').query({ date: DATE }).set(auth());
    const item = day.body.meals.find((m) => m.key === 'breakfast').items[0];
    const res = await request(app).delete(`/api/diary/items/${item.itemId}`).set('Authorization', `Bearer ${other}`);
    expect(res.status).toBe(404);
  });

  test('TC-D-10: vượt chỉ tiêu -> có cảnh báo', async () => {
    for (let i = 0; i < 5; i += 1) {
      await request(app).post('/api/diary/items').set(auth())
        .send({ date: DATE, slot: 'dinner', foodId: phoId, servings: 1 });
    }
    const alerts = await request(app).get('/api/alerts').set(auth());
    const list = alerts.body.alerts || alerts.body;
    expect(JSON.stringify(list)).toMatch(/Vượt mục tiêu Calo/);
  });

  test('TC-D-11: bữa tạo bằng API cũ (/api/meals) vẫn hiện trong nhật ký', async () => {
    const meal = await request(app).post('/api/meals').set(auth()).send({ mealType: 'snack', date: '2026-12-12' });
    await request(app).post(`/api/meals/${meal.body.mealId}/items`).set(auth()).send({ foodId: comId, quantity: 200, unit: 'g' });
    const day = await request(app).get('/api/diary').query({ date: '2026-12-12' }).set(auth());
    const withItems = day.body.meals.filter((m) => m.items.length);
    expect(withItems).toHaveLength(1);
    expect(withItems[0].mealType).toBe('snack');
  });
});

describe('Bảo mật và lỗi chung', () => {
  test('TC-SEC-10: JSON sai cú pháp -> 400', async () => {
    const res = await request(app).post('/api/auth/login')
      .set('Content-Type', 'application/json').send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  test('TC-SEC-11: mã món sai -> 400 thay vì 500', async () => {
    const res = await request(app).get('/api/foods/abc');
    expect(res.status).toBe(400);
  });

  test('TC-SEC-12: đường dẫn lạ -> 404 JSON', async () => {
    const res = await request(app).get('/api/khong-ton-tai');
    expect(res.status).toBe(404);
  });

  test('TC-SEC-13: CORS chặn domain lạ, cho localhost', async () => {
    const evil = await request(app).get('/health').set('Origin', 'https://evil.example.com');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    const local = await request(app).get('/health').set('Origin', 'http://localhost:5173');
    expect(local.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  test('TC-SEC-14: đăng nhập được ghi audit log', async () => {
    await new Promise((r) => setTimeout(r, 50));
    const { rows } = await pool.query(`SELECT action_type, status FROM audit_logs WHERE action_type = 'login'`);
    expect(rows.length).toBeGreaterThan(0);
  });
});
