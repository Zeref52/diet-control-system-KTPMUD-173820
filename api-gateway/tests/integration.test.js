// Kiểm thử tích hợp với PostgreSQL thật (Test Report v2)
// Chạy: cần CSDL đã nạp database/schema.sql + database/seed.sql, rồi `npm test`
// Các test đánh dấu `test.failing` là LỖI ĐÃ BIẾT: CI vẫn xanh, khi Nam sửa xong
// test sẽ báo "đã pass" → đổi `test.failing` thành `test` để khóa lại.
require('dotenv').config();
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
// Giá trị mặc định khi chạy local không có file .env (CI tự đặt các biến này)
process.env.DB_HOST = process.env.DB_HOST || 'localhost';
process.env.DB_PORT = process.env.DB_PORT || '5432';
process.env.DB_USER = process.env.DB_USER || 'postgres';
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'postgres';
process.env.DB_NAME = process.env.DB_NAME || 'diet_control';

const { app, request, createUser, findFoodId } = require('./helpers/api');
const { pool, resetDb, closeDb } = require('./helpers/db');
const apiPool = require('../src/db/database').pool;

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

  test('TC-05-2: Tìm không dấu "pho bo" phải ra "Phở bò"', async () => {
    const res = await request(app).get('/api/foods/search').query({ q: 'pho bo' }).set(auth(token));
    expect(res.body.results.map((f) => f.name)).toContain('Phở bò');
  });

  test('TC-05-3: Giá trị dinh dưỡng trả về kiểu số, không phải chuỗi', async () => {
    const res = await request(app).get('/api/foods/search').query({ q: 'phở bò' }).set(auth(token));
    expect(typeof res.body.results[0].calories).toBe('number');
  });

test('TC-FOOD-01: Không truyền q → 400 MISSING_PARAM', async () => {
  const res = await request(app).get('/api/foods/search');

  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('MISSING_PARAM');
});

test('TC-FOOD-02: q chỉ chứa khoảng trắng → 400', async () => {
  const res = await request(app)
    .get('/api/foods/search?q=%20%20');

  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('MISSING_PARAM');
});

test.each(['0', '-1', 'abc', '1.5'])(
  'TC-FOOD-03: limit không hợp lệ (%s) → 400',
  async (limit) => {
    const res = await request(app)
      .get(`/api/foods/search?q=pho&limit=${limit}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_LIMIT');
  }
);

test('TC-FOOD-04: Tìm kiếm món ăn thành công → 200', async () => {
  const res = await request(app)
    .get('/api/foods/search?q=pho&limit=5');

  expect(res.status).toBe(200);
  expect(res.body.query).toBe('pho');
  expect(Array.isArray(res.body.results)).toBe(true);
  expect(res.body.total).toBe(res.body.results.length);
});

test('TC-FOOD-05: Giới hạn số kết quả → 200', async () => {
  const res = await request(app)
    .get('/api/foods/search?q=pho&limit=1');

  expect(res.status).toBe(200);
  expect(res.body.results.length).toBeLessThanOrEqual(1);
});

test('TC-FOOD-06: Món ăn không tồn tại → 404', async () => {
  const res = await request(app)
    .get('/api/foods/00000000-0000-0000-0000-000000000000');

  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('FOOD_NOT_FOUND');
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

  // ===== BỔ SUNG TEST CHO MEALS =====

  test('TC-MEAL-01: Tạo bữa ăn thiếu dữ liệu → 400', async () => {
    const res = await request(app)
      .post('/api/meals')
      .set(auth(tokenA))
      .send({ mealType: 'lunch' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_FIELDS');
  });

  test('TC-MEAL-02: Loại bữa ăn không hợp lệ → 400', async () => {
    const res = await request(app)
      .post('/api/meals')
      .set(auth(tokenA))
      .send({
        mealType: 'invalid',
        date: '2026-12-05'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_MEAL_TYPE');
  });

  test('TC-MEAL-03: Ngày không hợp lệ → 400', async () => {
    const res = await request(app)
      .post('/api/meals')
      .set(auth(tokenA))
      .send({
        mealType: 'lunch',
        date: '2026-02-30'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_DATE');
  });

  test('TC-MEAL-04: Lấy danh sách với ngày không hợp lệ → 400', async () => {
    const res = await request(app)
      .get('/api/meals?date=2026-02-30')
      .set(auth(tokenA));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_DATE');
  });

  test('TC-MEAL-05: Lấy chi tiết với UUID không hợp lệ → 400', async () => {
    const res = await request(app)
      .get('/api/meals/abc')
      .set(auth(tokenA));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_MEAL_ID');
  });

  test('TC-MEAL-06: Lấy bữa ăn không tồn tại → 404', async () => {
    const res = await request(app)
      .get('/api/meals/00000000-0000-4000-8000-000000000000')
      .set(auth(tokenA));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MEAL_NOT_FOUND');
  });

  test('TC-MEAL-07: Thêm món với mealId không hợp lệ → 400', async () => {
    const res = await request(app)
      .post('/api/meals/abc/items')
      .set(auth(tokenA))
      .send({
        foodId: phoBo,
        quantity: 100,
        unit: 'g'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_MEAL_ID');
  });

  test('TC-MEAL-08: Thêm món thiếu foodId → 400', async () => {
    const res = await request(app)
      .post(`/api/meals/${mealId}/items`)
      .set(auth(tokenA))
      .send({ quantity: 100 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_FIELDS');
  });

  test('TC-MEAL-09: Thêm món với foodId không hợp lệ → 400', async () => {
    const res = await request(app)
      .post(`/api/meals/${mealId}/items`)
      .set(auth(tokenA))
      .send({
        foodId: 'abc',
        quantity: 100,
        unit: 'g'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FOOD_ID');
  });

  test('TC-MEAL-10: Thêm món với đơn vị không hợp lệ → 400', async () => {
    const res = await request(app)
      .post(`/api/meals/${mealId}/items`)
      .set(auth(tokenA))
      .send({
        foodId: phoBo,
        quantity: 100,
        unit: 'pcs'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_UNIT');
  });

  test('TC-MEAL-11: Xóa món với mealId không hợp lệ → 400', async () => {
    const res = await request(app)
      .delete('/api/meals/abc/items/abc')
      .set(auth(tokenA));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_MEAL_ID');
  });

  test('TC-MEAL-12: Xóa món với itemId không hợp lệ → 400', async () => {
    const res = await request(app)
      .delete(`/api/meals/${mealId}/items/abc`)
      .set(auth(tokenA));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ITEM_ID');
  });

  test('TC-MEAL-13: Xóa bữa ăn không tồn tại → 404', async () => {
    const res = await request(app)
      .delete(
        '/api/meals/00000000-0000-4000-8000-000000000000/items/00000000-0000-4000-8000-000000000001'
      )
      .set(auth(tokenA));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MEAL_NOT_FOUND');
  });

  test('TC-MEAL-14: Thêm món không tồn tại → 404 FOOD_NOT_FOUND', async () => {
    const res = await request(app)
      .post(`/api/meals/${mealId}/items`)
      .set(auth(tokenA))
      .send({
        foodId: '00000000-0000-4000-8000-000000000099',
        quantity: 100,
        unit: 'g'
      });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('FOOD_NOT_FOUND');
  });

  test('TC-MEAL-15: Thêm món vào bữa ăn không tồn tại → 404', async () => {
    const res = await request(app)
      .post('/api/meals/00000000-0000-4000-8000-000000000099/items')
      .set(auth(tokenA))
      .send({
        foodId: phoBo,
        quantity: 100,
        unit: 'g'
      });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MEAL_NOT_FOUND');
  });

  test('TC-MEAL-16: Đơn vị không khớp món ăn → 400 UNIT_MISMATCH', async () => {
    const res = await request(app)
      .post(`/api/meals/${mealId}/items`)
      .set(auth(tokenA))
      .send({
        foodId: phoBo,
        quantity: 100,
        unit: 'ml'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNIT_MISMATCH');
    expect(res.body.error.expectedUnit).toBe('g');
  });

  test('TC-MEAL-17: Lấy chi tiết bữa ăn thành công → 200', async () => {
    const res = await request(app)
      .get(`/api/meals/${mealId}`)
      .set(auth(tokenA));

    expect(res.status).toBe(200);
    expect(res.body.meal.mealId).toBe(mealId);
    expect(Array.isArray(res.body.meal.items)).toBe(true);
  });

  test('TC-MEAL-18: Xóa món không tồn tại trong bữa ăn → 404', async () => {
    const res = await request(app)
      .delete(
        `/api/meals/${mealId}/items/00000000-0000-4000-8000-000000000099`
      )
      .set(auth(tokenA));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MEAL_ITEM_NOT_FOUND');
  });

  test('TC-MEAL-19: Xóa món thành công → 200, cập nhật tổng dinh dưỡng', async () => {
    // Tạo bữa ăn riêng để không ảnh hưởng các test khác
    const createRes = await request(app)
      .post('/api/meals')
      .set(auth(tokenA))
      .send({
        mealType: 'dinner',
        date: '2026-12-05'
      });

    expect(createRes.status).toBe(201);

    const newMealId = createRes.body.mealId;

    // Thêm 500g Phở bò
    const addRes = await request(app)
      .post(`/api/meals/${newMealId}/items`)
      .set(auth(tokenA))
      .send({
        foodId: phoBo,
        quantity: 500,
        unit: 'g'
      });

    expect(addRes.status).toBe(201);

    // Lấy itemId của món vừa thêm
    const detailRes = await request(app)
      .get(`/api/meals/${newMealId}`)
      .set(auth(tokenA));

    expect(detailRes.status).toBe(200);

    const item = detailRes.body.meal.items.find(
      (food) => food.foodId === phoBo
    );

    expect(item).toBeDefined();

    // Xóa món ăn
    const deleteRes = await request(app)
      .delete(`/api/meals/${newMealId}/items/${item.itemId}`)
      .set(auth(tokenA));

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.message).toBe('Xóa món ăn thành công');
    expect(deleteRes.body.removedItem.itemId).toBe(item.itemId);
    expect(deleteRes.body.removedNutrition.calories).toBeCloseTo(450, 1);

    // Tổng dinh dưỡng sau khi xóa phải bằng 0
    expect(Number(deleteRes.body.totalCalories)).toBe(0);
    expect(Number(deleteRes.body.totalCarbs)).toBe(0);
    expect(Number(deleteRes.body.totalProtein)).toBe(0);
    expect(Number(deleteRes.body.totalFat)).toBe(0);
  });

test('TC-MEAL-20: Database không kết nối được khi xóa món → 500', async () => {
  const originalConnect = apiPool.connect;

  try {
    apiPool.connect = jest.fn().mockRejectedValue(
      new Error('Database connection failed')
    );

    const res = await request(app)
      .delete(`/api/meals/${mealId}/items/00000000-0000-4000-8000-000000000099`)
      .set(auth(tokenA));

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(apiPool.connect).toHaveBeenCalledTimes(1);
  } finally {
    apiPool.connect = originalConnect;
  }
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
  test('TC-10-2: Thiếu trường mục tiêu bắt buộc → 400', async () => {
    const res = await request(app)
      .post('/api/goals')
      .set(auth(token))
      .send({
        targetCalories: 2000,
        targetCarbs: 250
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_FIELDS');
  });

  test('TC-10-3: Mục tiêu âm → 400 INVALID_GOALS', async () => {
    const res = await request(app)
      .post('/api/goals')
      .set(auth(token))
      .send({
        targetCalories: -100,
        targetCarbs: 200,
        targetProtein: 100,
        targetFat: 60
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_GOALS');
  });

  test('TC-10-4: Mục tiêu không phải số → 400 INVALID_GOALS', async () => {
    const res = await request(app)
      .post('/api/goals')
      .set(auth(token))
      .send({
        targetCalories: '2000',
        targetCarbs: 200,
        targetProtein: 100,
        targetFat: 60
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_GOALS');
  });

  test('TC-10-5: Mục tiêu tùy chọn âm → 400 INVALID_GOALS', async () => {
    const res = await request(app)
      .post('/api/goals')
      .set(auth(token))
      .send({
        targetCalories: 2000,
        targetCarbs: 250,
        targetProtein: 100,
        targetFat: 60,
        targetFiber: -5
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_GOALS');
  });

  test('TC-10-6: Ngày bắt đầu không hợp lệ → 400', async () => {
    const res = await request(app)
      .post('/api/goals')
      .set(auth(token))
      .send({
        targetCalories: 2000,
        targetCarbs: 250,
        targetProtein: 100,
        targetFat: 60,
        startDate: '2026-02-30'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_START_DATE');
  });

  test('TC-10-7: Ngày kết thúc không hợp lệ → 400', async () => {
    const res = await request(app)
      .post('/api/goals')
      .set(auth(token))
      .send({
        targetCalories: 2000,
        targetCarbs: 250,
        targetProtein: 100,
        targetFat: 60,
        endDate: 'khong-phai-ngay'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_END_DATE');
  });

  test('TC-10-8: Ngày bắt đầu sau ngày kết thúc → 400', async () => {
    const res = await request(app)
      .post('/api/goals')
      .set(auth(token))
      .send({
        targetCalories: 2000,
        targetCarbs: 250,
        targetProtein: 100,
        targetFat: 60,
        startDate: '2026-12-10',
        endDate: '2026-12-01'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_DATE_RANGE');
  });

  test('TC-10-9: Cập nhật mục tiêu đã tồn tại → 200', async () => {
    const res = await request(app)
      .post('/api/goals')
      .set(auth(token))
      .send({
        targetCalories: 2200,
        targetCarbs: 260,
        targetProtein: 110,
        targetFat: 65,
        targetFiber: 25,
        targetSugar: 35,
        targetSodium: 1800,
        startDate: '2026-12-01',
        endDate: '2026-12-31'
      });

    expect(res.status).toBe(200);
    expect(res.body.goals.targetCalories).toBe(2200);
    expect(res.body.goals.targetFiber).toBe(25);
  });

  test('TC-11-1: Ăn 675 kcal khi mục tiêu 500 kcal → có cảnh báo vượt ngưỡng', async () => {
    const res = await request(app).get('/api/alerts').set(auth(token));
    expect(res.body.alerts.length).toBeGreaterThan(0);
  });

    test('TC-11-2: Danh sách cảnh báo có đầy đủ thông tin', async () => {
    const res = await request(app)
      .get('/api/alerts')
      .set(auth(token));

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.alerts)).toBe(true);
    expect(res.body.alerts.length).toBeGreaterThan(0);

    const alert = res.body.alerts[0];

    expect(alert).toHaveProperty('alertId');
    expect(alert).toHaveProperty('type');
    expect(alert).toHaveProperty('title');
    expect(alert).toHaveProperty('message');
    expect(alert).toHaveProperty('isRead');
    expect(alert).toHaveProperty('createdAt');
    expect(typeof res.body.unreadCount).toBe('number');
  });

  test('TC-11-3: Đánh dấu cảnh báo là đã đọc → 200', async () => {
    const alertsRes = await request(app)
      .get('/api/alerts')
      .set(auth(token));

    const alert = alertsRes.body.alerts.find(item => !item.isRead);

    expect(alert).toBeDefined();

    const res = await request(app)
      .put(`/api/alerts/${alert.alertId}/read`)
      .set(auth(token));

    expect(res.status).toBe(200);
    expect(res.body.alertId).toBe(alert.alertId);
    expect(res.body.message).toBe('Đã đánh dấu cảnh báo là đã đọc');
  });

  test('TC-11-4: Đánh dấu cảnh báo không tồn tại → 404', async () => {
    const res = await request(app)
      .put('/api/alerts/00000000-0000-4000-8000-000000000099/read')
      .set(auth(token));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ALERT_NOT_FOUND');
  });

  test('TC-11-5: Kiểm tra số cảnh báo chưa đọc sau khi cập nhật', async () => {
    const res = await request(app)
      .get('/api/alerts')
      .set(auth(token));

    expect(res.status).toBe(200);

    const expectedUnread = res.body.alerts.filter(
      alert => !alert.isRead
    ).length;

    expect(res.body.unreadCount).toBe(expectedUnread);
  });

  test('TC-12-1: Tạo báo cáo tuần → 201, tổng calo đúng', async () => {
    const res = await request(app).post('/api/reports/generate').set(auth(token)).send({ startDate: '2026-11-28', endDate: '2026-12-04' });
    expect(res.status).toBe(201);
    expect(res.body.data.nutrition.calories).toBeCloseTo(675, 1);
  });

  test('TC-12-2: Tải báo cáo dạng PDF', async () => {
    const gen = await request(app).post('/api/reports/generate').set(auth(token)).send({ startDate: '2026-11-28', endDate: '2026-12-04' });
    const res = await request(app).get(gen.body.reportUrl).set(auth(token));
    expect(res.headers['content-type']).toContain('application/pdf');
  });

  test('TC-12-3: Thiếu ngày bắt đầu hoặc kết thúc → 400', async () => {
    const res = await request(app)
      .post('/api/reports/generate')
      .set(auth(token))
      .send({ startDate: '2026-12-01' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_FIELDS');
  });

  test('TC-12-4: Ngày báo cáo không hợp lệ → 400', async () => {
    const res = await request(app)
      .post('/api/reports/generate')
      .set(auth(token))
      .send({
        startDate: '2026-02-30',
        endDate: '2026-12-04'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_DATE');
  });

  test('TC-12-5: Ngày bắt đầu sau ngày kết thúc → 400', async () => {
    const res = await request(app)
      .post('/api/reports/generate')
      .set(auth(token))
      .send({
        startDate: '2026-12-10',
        endDate: '2026-12-01'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_DATE_RANGE');
  });

  test('TC-12-6: Lấy nội dung báo cáo JSON → 200', async () => {
    const gen = await request(app)
      .post('/api/reports/generate')
      .set(auth(token))
      .send({
        startDate: '2026-11-28',
        endDate: '2026-12-04'
      });

    const res = await request(app)
      .get(gen.body.dataUrl)
      .set(auth(token));

    expect(res.status).toBe(200);
    expect(res.body.reportId).toBe(gen.body.reportId);
    expect(res.body.data.nutrition.calories).toBeCloseTo(675, 1);
  });

  test('TC-12-7: Report ID sai định dạng → 400', async () => {
    const res = await request(app)
      .get('/api/reports/abc123')
      .set(auth(token));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REPORT_ID');
  });

  test('TC-12-8: Báo cáo không tồn tại → 404', async () => {
    const res = await request(app)
      .get('/api/reports/00000000-0000-4000-8000-000000000099')
      .set(auth(token));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('REPORT_NOT_FOUND');
  });

  test('TC-12-9: Report ID sai định dạng khi tải PDF → 400', async () => {
    const res = await request(app)
      .get('/api/reports/abc123/pdf')
      .set(auth(token));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REPORT_ID');
  });

  test('TC-12-10: Báo cáo không tồn tại khi tải PDF → 404', async () => {
    const res = await request(app)
      .get('/api/reports/00000000-0000-4000-8000-000000000099/pdf')
      .set(auth(token));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('REPORT_NOT_FOUND');
  });
});

describe('Hồ sơ sức khỏe (Profiles)', () => {
  let token;
  const profileData = {
    age: 25,
    gender: 'male',
    height: 170,
    weight: 65,
    activityLevel: 'moderate',
    medicalConditions: ['none'],
    allergies: ['none'],
  };

  beforeAll(async () => {
    token = await createUser('profiles@test.vn');
  });

  test('TC-PROFILE-01: Chưa có hồ sơ → 404 PROFILE_NOT_FOUND', async () => {
    const res = await request(app)
      .get('/api/profiles')
      .set(auth(token));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PROFILE_NOT_FOUND');
  });

  test('TC-PROFILE-02: Tạo hồ sơ thành công → 201', async () => {
    const res = await request(app)
      .post('/api/profiles')
      .set(auth(token))
      .send(profileData);

    expect(res.status).toBe(201);
    expect(res.body.message).toBe('Tạo hồ sơ sức khỏe thành công');
    expect(res.body.profileId).toBeDefined();
  });

  test('TC-PROFILE-03: Đọc hồ sơ thành công → 200', async () => {
    const res = await request(app)
      .get('/api/profiles')
      .set(auth(token));

    expect(res.status).toBe(200);
    expect(res.body.profile.age).toBe(25);
    expect(res.body.profile.gender).toBe('male');
    expect(typeof res.body.profile.height).toBe('number');
    expect(typeof res.body.profile.weight).toBe('number');
  });

  test('TC-PROFILE-04: Tạo hồ sơ trùng → 409', async () => {
    const res = await request(app)
      .post('/api/profiles')
      .set(auth(token))
      .send(profileData);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROFILE_ALREADY_EXISTS');
  });

  test('TC-PROFILE-05: Thiếu dữ liệu khi tạo → 400', async () => {
    const res = await request(app)
      .post('/api/profiles')
      .set(auth(token))
      .send({ age: 25 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_FIELDS');
  });

  test('TC-PROFILE-06: Dữ liệu không hợp lệ khi tạo → 400', async () => {
    const res = await request(app)
      .post('/api/profiles')
      .set(auth(token))
      .send({ ...profileData, gender: 'invalid' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PROFILE_DATA');
  });

  test('TC-PROFILE-07: Cập nhật hồ sơ thành công → 200', async () => {
    const updated = { ...profileData, weight: 68 };

    const res = await request(app)
      .put('/api/profiles')
      .set(auth(token))
      .send(updated);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Cập nhật hồ sơ sức khỏe thành công');
  });

  test('TC-PROFILE-08: Cập nhật hồ sơ với dữ liệu không hợp lệ → 400', async () => {
    const res = await request(app)
      .put('/api/profiles')
      .set(auth(token))
      .send({ ...profileData, age: 0 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PROFILE_DATA');
  });

  test('TC-PROFILE-09: Không có token → 401', async () => {
    const res = await request(app).get('/api/profiles');

    expect(res.status).toBe(401);
  });
});
