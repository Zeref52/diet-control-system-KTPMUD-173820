// Test tích hợp: người dùng tự thêm món vào danh sách món ăn
jest.mock('pdfkit', () => require('./mocks/pdfkit'));
const { app, request, createUser, findFoodId } = require('./helpers/api');
const { resetDb, closeDb } = require('./helpers/db');

let tokenA;
let tokenB;
const A = () => ({ Authorization: `Bearer ${tokenA}` });
const B = () => ({ Authorization: `Bearer ${tokenB}` });
const DATE = '2026-12-16';
let manualId;

beforeAll(async () => {
  await resetDb();
  tokenA = await createUser('custom_a@example.com');
  tokenB = await createUser('custom_b@example.com');
  await request(app).put('/api/health/plan').set(A())
    .send({ age: 21, gender: 'male', height: 170, weight: 78, activityLevel: 'light', chronotype: 'office', today: DATE });
  await request(app).put('/api/health/plan').set(B())
    .send({ age: 20, gender: 'female', height: 158, weight: 50, activityLevel: 'light', chronotype: 'office', today: DATE });
});

afterAll(async () => {
  await resetDb();
  await closeDb();
});

describe('Tự thêm món /api/foods', () => {
  test('TC-CF-1: nhập số liệu -> tạo món riêng, khẩu phần "1 bát" và "½ bát"', async () => {
    const res = await request(app).post('/api/foods').set(A()).send({
      name: 'Bún ốc nhà làm', category: 'Món nước', portionName: 'bát', servingSize: 450,
      calories: 420, protein: 20, carbs: 60, fat: 10,
    });
    expect(res.status).toBe(201);
    manualId = res.body.food.foodId;
    expect(res.body.food).toMatchObject({ name: 'Bún ốc nhà làm', isVerified: false, isMine: true, calories: 420, servingSize: 450 });
    expect(res.body.food.portions.map((p) => p.unitName)).toEqual(['1 bát', '½ bát']);
  });

  test('TC-CF-2: chỉ người tạo thấy món; khách và người khác không thấy', async () => {
    const mine = await request(app).get('/api/foods/search').query({ q: 'bun oc nha' }).set(A());
    expect(mine.body.results.map((f) => f.name)).toContain('Bún ốc nhà làm');
    const other = await request(app).get('/api/foods/search').query({ q: 'bun oc nha' }).set(B());
    expect(other.body.results).toHaveLength(0);
    const guest = await request(app).get('/api/foods').query({ q: 'Bún ốc nhà' });
    expect(guest.body.total).toBe(0);
    const list = await request(app).get('/api/foods').query({ mine: '1' }).set(A());
    expect(list.body.foods.map((f) => f.name)).toEqual(['Bún ốc nhà làm']);
    const detail = await request(app).get(`/api/foods/${manualId}`).set(B());
    expect(detail.status).toBe(404);
  });

  test('TC-CF-3: trùng tên (kể cả không dấu) hoặc dữ liệu sai -> 409 / 400 / 401', async () => {
    const dupSystem = await request(app).post('/api/foods').set(A()).send({ name: 'pho bo', servingSize: 500, calories: 450 });
    expect(dupSystem.status).toBe(409);
    const dupOwn = await request(app).post('/api/foods').set(A()).send({ name: 'BÚN ỐC NHÀ LÀM', servingSize: 400, calories: 400 });
    expect(dupOwn.status).toBe(409);
    expect((await request(app).post('/api/foods').set(A()).send({ name: 'A', servingSize: 100, calories: 10 })).status).toBe(400);
    expect((await request(app).post('/api/foods').set(A()).send({ name: 'Món thử', servingSize: 0, calories: 10 })).status).toBe(400);
    expect((await request(app).post('/api/foods').set(A()).send({ name: 'Món thử', servingSize: 100, calories: -5 })).status).toBe(400);
    expect((await request(app).post('/api/foods').set(A()).send({ name: 'Món thử', servingSize: 100 })).status).toBe(400);
    expect((await request(app).post('/api/foods').set(A()).send({ name: 'Món thử', servingSize: 100, calories: 10, category: 'Lạ' })).status).toBe(400);
    expect((await request(app).post('/api/foods').send({ name: 'Món thử', servingSize: 100, calories: 10 })).status).toBe(401);
  });

  test('TC-CF-4: ghép từ thành phần -> dinh dưỡng bằng tổng thành phần', async () => {
    const noodle = await findFoodId(tokenA, 'Mì gói (mì tôm)');
    const egg = await findFoodId(tokenA, 'Trứng gà');
    const res = await request(app).post('/api/foods').set(A()).send({
      name: 'Mì tôm 2 trứng', category: 'Món nước', portionName: 'bát',
      components: [{ foodId: noodle, grams: 75, label: '1 gói' }, { foodId: egg, grams: 100, label: '2 quả' }],
    });
    expect(res.status).toBe(201);
    expect(res.body.food.calories).toBeCloseTo(345 + 150, 0);
    expect(res.body.food.servingSize).toBe(175);
    expect(res.body.food.components.map((c) => c.unitName)).toEqual(['1 gói', '2 quả']);

    const bad = await request(app).post('/api/foods').set(A()).send({ name: 'Ghép lỗi', components: [{ foodId: egg, grams: 50 }, { foodId: egg, grams: 50 }] });
    expect(bad.status).toBe(400);
  });

  test('TC-CF-5: ghi món tự thêm vào nhật ký; người khác không dùng được', async () => {
    const ok = await request(app).post('/api/diary/items').set(A()).send({ date: DATE, slot: 'lunch', foodId: manualId });
    expect(ok.status).toBe(201);
    expect(ok.body.day.meals.find((m) => m.key === 'lunch').calories).toBe(420);
    const other = await request(app).post('/api/diary/items').set(B()).send({ date: DATE, slot: 'lunch', foodId: manualId });
    expect(other.status).toBe(404);
  });

  test('TC-CF-6: xóa món: đã ghi nhật ký -> 409; chưa dùng -> xóa được; món người khác -> 404', async () => {
    expect((await request(app).delete(`/api/foods/${manualId}`).set(A())).status).toBe(409);
    const created = await request(app).post('/api/foods').set(A()).send({ name: 'Món để xóa', servingSize: 100, calories: 100 });
    expect((await request(app).delete(`/api/foods/${created.body.food.foodId}`).set(B())).status).toBe(404);
    const del = await request(app).delete(`/api/foods/${created.body.food.foodId}`).set(A());
    expect(del.status).toBe(200);
    const pho = await findFoodId(tokenA, 'Phở bò');
    expect((await request(app).delete(`/api/foods/${pho}`).set(A())).status).toBe(404);
  });

  test('TC-CF-7: gợi ý "Hôm nay ăn gì" không đề xuất thành phần lẻ hay món tự thêm', async () => {
    const res = await request(app).get('/api/recommendations/meals').query({ date: DATE, mealType: 'lunch' }).set(A());
    expect(res.status).toBe(200);
    const list = JSON.stringify(res.body);
    expect(list).not.toMatch(/Dầu ăn|Đường"|Bún ốc nhà làm|Nước dùng phở/);
  });
});
