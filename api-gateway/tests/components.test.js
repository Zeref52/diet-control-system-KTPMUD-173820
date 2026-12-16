// Test tích hợp: thành phần món ăn (mì tôm + trứng, phở = bánh phở + thịt bò + nước dùng...)
jest.mock('pdfkit', () => require('./mocks/pdfkit'));
const { app, request, createUser } = require('./helpers/api');
const { resetDb, closeDb } = require('./helpers/db');
const { COMPOSITIONS, INGREDIENTS } = require('../src/db/ingredients');

let token;
const auth = () => ({ Authorization: `Bearer ${token}` });
const DATE = '2026-12-16';

async function search(q) {
  const res = await request(app).get('/api/foods/search').query({ q }).set(auth());
  expect(res.status).toBe(200);
  return res.body.results;
}

beforeAll(async () => {
  await resetDb();
  token = await createUser('parts_tester@example.com');
  await request(app).put('/api/health/plan').set(auth())
    .send({ age: 21, gender: 'male', height: 170, weight: 78, activityLevel: 'light', chronotype: 'office', today: DATE });
});

afterAll(async () => {
  await resetDb();
  await closeDb();
});

describe('Thành phần món ăn', () => {
  test('TC-PART-1: tìm được thành phần riêng, có khẩu phần quen thuộc', async () => {
    const egg = (await search('trung ga')).find((f) => f.name === 'Trứng gà');
    expect(egg).toBeDefined();
    expect(egg.category).toBe('Thành phần');
    expect(egg.portions.find((p) => p.isDefault)).toMatchObject({ unitName: '1 quả', grams: 50 });
    expect(egg.calories).toBe(75);

    const noodle = (await search('mi tom')).find((f) => f.name === 'Mì gói (mì tôm)');
    expect(noodle.portions[0]).toMatchObject({ unitName: '1 gói (75 g)', grams: 75 });
  });

  test('TC-PART-2: Phở bò trả kèm thành phần, tổng calo xấp xỉ giá trị của món', async () => {
    const pho = (await search('pho bo')).find((f) => f.name === 'Phở bò');
    const names = pho.components.map((c) => c.name);
    expect(names).toEqual(['Bánh phở', 'Thịt bò chín', 'Nước dùng phở', 'Hành, rau thơm, giá']);
    const sum = pho.components.reduce((s, c) => s + c.calories, 0);
    expect(Math.abs(sum - pho.calories) / pho.calories).toBeLessThan(0.1);
  });

  test('TC-PART-3: mọi món ghép có tổng thành phần lệch không quá 10% so với món', async () => {
    for (const dishName of Object.keys(COMPOSITIONS)) {
      const dish = (await search(dishName)).find((f) => f.name === dishName);
      expect(dish).toBeDefined();
      expect(dish.components.length).toBe(COMPOSITIONS[dishName].length);
      const sum = dish.components.reduce((s, c) => s + c.calories, 0);
      expect(Math.abs(sum - dish.calories) / dish.calories).toBeLessThan(0.1);
    }
    expect(INGREDIENTS.length).toBeGreaterThanOrEqual(20);
  });

  test('TC-PART-4: món ghép mới "Mì tôm trứng" = 1 gói mì + 1 quả trứng + hành', async () => {
    const dish = (await search('mi tom trung')).find((f) => f.name === 'Mì tôm trứng');
    expect(dish.components.map((c) => c.name)).toEqual(['Mì gói (mì tôm)', 'Trứng gà', 'Hành, rau thơm, giá']);
    expect(dish.calories).toBeCloseTo(345 + 75 + 3.8, 0);
    expect(dish.portions.find((p) => p.isDefault).unitName).toBe('1 bát');
  });

  test('TC-PART-5: thêm theo thành phần (2 quả trứng) -> mỗi thành phần một dòng, calo cộng đúng', async () => {
    const dish = (await search('mi tom trung')).find((f) => f.name === 'Mì tôm trứng');
    const [noodle, egg] = dish.components;
    const res = await request(app).post('/api/diary/items').set(auth()).send({
      date: DATE, slot: 'breakfast', foodId: dish.foodId,
      components: [
        { foodId: noodle.foodId, grams: noodle.grams, label: '1 gói (75 g)' },
        { foodId: egg.foodId, grams: 100, label: '2 quả' },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/Mì tôm trứng theo 2 thành phần/);
    const meal = res.body.day.meals.find((m) => m.key === 'breakfast');
    expect(meal.items).toHaveLength(2);
    expect(meal.items.map((i) => i.portionLabel)).toEqual(expect.arrayContaining(['2 quả · Mì tôm trứng']));
    expect(meal.calories).toBeCloseTo(345 + 150, 0);
  });

  test('TC-PART-6: dữ liệu thành phần sai -> 400 / 404', async () => {
    const dish = (await search('pho bo')).find((f) => f.name === 'Phở bò');
    const bad1 = await request(app).post('/api/diary/items').set(auth())
      .send({ date: DATE, slot: 'lunch', foodId: dish.foodId, components: [] });
    expect(bad1.status).toBe(400);
    const bad2 = await request(app).post('/api/diary/items').set(auth())
      .send({ date: DATE, slot: 'lunch', foodId: dish.foodId, components: [{ foodId: dish.foodId, grams: 0 }] });
    expect(bad2.status).toBe(400);
    const bad3 = await request(app).post('/api/diary/items').set(auth())
      .send({ date: DATE, slot: 'lunch', foodId: dish.foodId, components: [{ foodId: '11111111-1111-4111-8111-111111111111', grams: 50 }] });
    expect(bad3.status).toBe(404);
  });
});
