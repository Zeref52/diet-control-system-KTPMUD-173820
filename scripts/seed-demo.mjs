// Nạp nhật ký 7 ngày gần nhất (dữ liệu giả lập) cho tài khoản demo.
// Dùng: node scripts/seed-demo.mjs [địa chỉ web]
//   ví dụ: node scripts/seed-demo.mjs https://dietcare-n05.vercel.app
// Ngày nào đã có món thì bỏ qua, nên chạy lại nhiều lần không bị trùng.

const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const EMAIL = process.env.DEMO_EMAIL || 'demo.n05@dietcare.test';
const PASSWORD = process.env.DEMO_PASSWORD || 'DemoN05@2026';

const MENU = {
  breakfast: ['Phở bò', 'Bánh mì thịt', 'Xôi mặn', 'Bún bò Huế'],
  lunch: ['Cơm tấm', 'Bún chả', 'Cơm gà Hội An', 'Phở gà'],
  dinner: ['Bún riêu', 'Cháo gà', 'Miến gà', 'Bánh cuốn'],
  snack: ['Sữa chua', 'Sữa đậu nành', 'Chè đậu đen']
};

let token;
async function call(method, path, body) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function day(offset) {
  const now = new Date(Date.now() - offset * 86400000);
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
}

let login = await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD });
if (login.status === 401) {
  await call('POST', '/auth/register', { email: EMAIL, password: PASSWORD, firstName: 'Demo', lastName: 'N05' });
  login = await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD });
}
if (login.status !== 200) {
  console.error('Không đăng nhập được tài khoản demo:', login.status, login.data?.error?.message);
  process.exit(1);
}
token = login.data.token;

const health = await call('GET', '/health');
if (!health.data.configured) {
  const saved = await call('PUT', '/health/plan', {
    age: 21, gender: 'male', height: 170, weight: 72, activityLevel: 'light',
    goalType: 'lose', targetWeight: 65, weeklyRate: 0.5, chronotype: 'office'
  });
  console.log('Lập kế hoạch dinh dưỡng:', saved.status);
}

const foods = new Map();
async function findFood(name) {
  if (!foods.has(name)) {
    const { data } = await call('GET', `/foods/search?q=${encodeURIComponent(name)}`);
    foods.set(name, data.results?.find((f) => f.name === name) || data.results?.[0]);
  }
  return foods.get(name);
}

for (let offset = 6; offset >= 0; offset -= 1) {
  const date = day(offset);
  const { data: diary } = await call('GET', `/diary?date=${date}`);
  if (diary.totals?.calories > 0) {
    console.log(date, 'đã có dữ liệu, bỏ qua');
    continue;
  }
  let added = 0;
  for (const slot of diary.meals) {
    const options = MENU[slot.mealType] || MENU.snack;
    const food = await findFood(options[(offset + slot.key.length) % options.length]);
    if (!food) continue;
    const res = await call('POST', '/diary/items', { date, slot: slot.key, foodId: food.foodId });
    if (res.status < 300) added += 1;
    else console.log('  lỗi', food.name, res.status, res.data?.error?.message);
  }
  console.log(date, `đã thêm ${added} món`);
}

const plans = await call('GET', '/plans');
if (!plans.data.plan) {
  const created = await call('POST', '/plans', {
    type: 'vegetables', title: 'Tăng cường rau xanh', description: 'Mỗi bữa chính có ít nhất một phần rau.',
    duration: 30, startDate: day(6)
  });
  const { planId } = created.data.plan;
  for (const offset of [6, 5, 3, 2, 1]) await call('POST', `/plans/${planId}/logs`, { completedDate: day(offset) });
  console.log('Đã tạo thói quen mẫu');
}
