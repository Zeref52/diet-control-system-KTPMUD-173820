'use strict';

/**
 * Thành phần món ăn (nguyên liệu) và cách ghép món.
 *
 * - INGREDIENTS: thành phần dùng riêng được (mì gói, trứng, bánh phở, thịt bò, nước dùng...).
 *   Số liệu tính trên 100 g, lấy theo mức trung bình, tham khảo Bảng thành phần dinh dưỡng
 *   thực phẩm Việt Nam; giá trị lưu trong bảng foods là cho khẩu phần mặc định.
 * - NEW_DISHES: món ghép mới, dinh dưỡng = tổng các thành phần.
 * - COMPOSITIONS: món có sẵn được tách thành phần (tổng xấp xỉ giá trị của món).
 */

// [tên, nhóm, {cal, carbs, protein, fat, fiber, sugar, sodium} trên 100 g, khẩu phần [tên, gram, mặc định]]
const INGREDIENTS = [
  ['Bánh phở', [143, 32, 3.2, 0.4, 0.5, 0, 10], [['1 phần (190 g)', 190, true], ['100 g', 100]]],
  ['Bún tươi', [110, 25.7, 1.7, 0.1, 0.5, 0, 5], [['1 phần (200 g)', 200, true], ['100 g', 100]]],
  ['Mì gói (mì tôm)', [460, 60, 9, 20, 2, 3, 1800], [['1 gói (75 g)', 75, true], ['2 gói', 150]]],
  ['Trứng gà', [150, 1, 13, 10.5, 0, 1, 140], [['1 quả', 50, true], ['2 quả', 100]]],
  ['Trứng vịt', [184, 1, 13, 14, 0, 1, 190], [['1 quả', 65, true], ['2 quả', 130]]],
  ['Trứng ốp la', [196, 1, 13.6, 15, 0, 1, 210], [['1 quả', 55, true], ['2 quả', 110]]],
  ['Thịt bò chín', [170, 0, 26, 7, 0, 0, 60], [['1 phần (70 g)', 70, true], ['100 g', 100]]],
  ['Thịt gà luộc', [165, 0, 26, 6.5, 0, 0, 70], [['1 phần (60 g)', 60, true], ['100 g', 100]]],
  ['Thịt lợn nướng', [260, 4, 22, 17, 0, 3, 500], [['1 phần (100 g)', 100, true], ['50 g', 50]]],
  ['Sườn nướng', [250, 5, 20, 16.5, 0, 4, 450], [['1 miếng (120 g)', 120, true], ['½ miếng', 60]]],
  ['Chả lụa (giò lụa)', [136, 0, 21.5, 5.5, 0, 0, 800], [['2 lát (50 g)', 50, true], ['100 g', 100]]],
  ['Xúc xích', [260, 3, 12, 22, 0, 1, 900], [['1 cái (40 g)', 40, true], ['2 cái', 80]]],
  ['Pate', [300, 3, 13, 26, 0, 1, 700], [['1 phần (30 g)', 30, true], ['2 phần', 60]]],
  ['Tôm luộc', [99, 0.2, 21, 1.1, 0, 0, 220], [['1 phần (100 g)', 100, true], ['50 g', 50]]],
  ['Đậu phụ', [95, 0.7, 10.9, 5.4, 0.4, 0, 7], [['1 bìa (100 g)', 100, true], ['½ bìa', 50]]],
  ['Bánh mì không', [249, 52.6, 7.9, 0.8, 2.5, 4, 450], [['1 ổ (80 g)', 80, true], ['½ ổ', 40]]],
  ['Nước dùng phở', [25, 1, 1.5, 1.6, 0, 0.5, 400], [['1 bát (250 g)', 250, true], ['½ bát', 125]]],
  ['Nước dùng bún bò', [40, 1.5, 1.5, 3, 0, 0.5, 450], [['1 bát (200 g)', 200, true], ['½ bát', 100]]],
  ['Nước chấm pha', [50, 11, 1.5, 0, 0, 10, 1500], [['1 bát nhỏ (80 g)', 80, true], ['1 chén (30 g)', 30]]],
  ['Hành, rau thơm, giá', [25, 4.5, 2, 0.3, 2, 1, 10], [['1 nắm (20 g)', 20, true]]],
  ['Rau sống, dưa leo', [15, 3, 0.8, 0.1, 1, 1.5, 5], [['1 đĩa nhỏ (50 g)', 50, true]]],
  ['Sốt mayonnaise', [680, 1, 1, 75, 0, 1, 600], [['1 thìa (15 g)', 15, true]]],
  ['Dầu ăn', [900, 0, 0, 100, 0, 0, 0], [['1 thìa (10 g)', 10, true]]],
  ['Đường', [400, 100, 0, 0, 0, 100, 0], [['1 thìa (5 g)', 5, true]]],
  ['Sữa tươi không đường', [61, 4.8, 3.2, 3.3, 0, 4.8, 44], [['1 hộp (180 ml)', 180, true]]]
];

const CATEGORY = 'Thành phần';

// [thành phần, gram trong 1 khẩu phần món, nhãn hiển thị]
const COMPOSITIONS = {
  'Phở bò': [['Bánh phở', 190, '1 phần (190 g)'], ['Thịt bò chín', 70, '1 phần (70 g)'], ['Nước dùng phở', 220, '1 bát (220 g)'], ['Hành, rau thơm, giá', 20, '1 nắm (20 g)']],
  'Phở gà': [['Bánh phở', 170, '1 phần (170 g)'], ['Thịt gà luộc', 60, '1 phần (60 g)'], ['Nước dùng phở', 250, '1 bát (250 g)'], ['Hành, rau thơm, giá', 20, '1 nắm (20 g)']],
  'Bún chả': [['Bún tươi', 200, '1 phần (200 g)'], ['Thịt lợn nướng', 100, '1 phần (100 g)'], ['Nước chấm pha', 80, '1 bát nhỏ (80 g)'], ['Rau sống, dưa leo', 20, 'rau sống (20 g)']],
  'Bún bò Huế': [['Bún tươi', 200, '1 phần (200 g)'], ['Thịt bò chín', 60, '1 phần (60 g)'], ['Chả lụa (giò lụa)', 40, '1 khoanh (40 g)'], ['Nước dùng bún bò', 180, '1 bát (180 g)'], ['Hành, rau thơm, giá', 20, '1 nắm (20 g)']],
  'Cơm tấm': [['Cơm trắng', 220, '1 đĩa cơm (220 g)'], ['Sườn nướng', 120, '1 miếng (120 g)'], ['Nước chấm pha', 30, '1 chén (30 g)'], ['Rau sống, dưa leo', 30, 'dưa leo, rau (30 g)']],
  'Bánh mì thịt': [['Bánh mì không', 80, '1 ổ (80 g)'], ['Pate', 30, '1 phần (30 g)'], ['Chả lụa (giò lụa)', 50, '2 lát (50 g)'], ['Sốt mayonnaise', 15, '1 thìa (15 g)'], ['Rau sống, dưa leo', 20, 'rau, dưa (20 g)']],
  'Bánh mì pate': [['Bánh mì không', 80, '1 ổ (80 g)'], ['Pate', 50, '1 phần lớn (50 g)'], ['Sốt mayonnaise', 5, '1 thìa nhỏ (5 g)'], ['Rau sống, dưa leo', 20, 'rau, dưa (20 g)']],
  'Mì tôm xào trứng': [['Mì gói (mì tôm)', 75, '1 gói (75 g)'], ['Trứng gà', 50, '1 quả'], ['Hành, rau thơm, giá', 20, '1 nắm (20 g)']],
  'Mì tôm trứng': [['Mì gói (mì tôm)', 75, '1 gói (75 g)'], ['Trứng gà', 50, '1 quả'], ['Hành, rau thơm, giá', 15, 'hành, rau (15 g)']]
};

// Món ghép mới (chưa có trong 150 món): dinh dưỡng = tổng thành phần
const NEW_DISHES = [{ name: 'Mì tôm trứng', category: 'Món nước' }];

const r1 = (v) => Math.round(v * 10) / 10;

async function insertFood(client, name, category, grams, values) {
  const [cal, carbs, protein, fat, fiber, sugar, sodium] = values;
  const { rows } = await client.query(
    `INSERT INTO foods (name, category, serving_size, calories, carbs, protein, fat, fiber, sugar, sodium, is_verified)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE) RETURNING food_id`,
    [name, category, grams, r1(cal), r1(carbs), r1(protein), r1(fat), r1(fiber), r1(sugar), r1(sodium)]
  );
  return rows[0].food_id;
}

/** Thêm thành phần và món ghép còn thiếu (so theo tên). Trả về số món đã thêm. */
async function seedIngredients(client) {
  let added = 0;
  for (const [name, per100, portions] of INGREDIENTS) {
    const exists = await client.query('SELECT 1 FROM foods WHERE name = $1 LIMIT 1', [name]);
    if (exists.rows.length) continue;
    const grams = portions.find((p) => p[2])[1];
    const id = await insertFood(client, name, CATEGORY, grams, per100.map((v) => (v * grams) / 100));
    let order = 1;
    for (const [unitName, g, isDefault] of portions) {
      await client.query(
        `INSERT INTO food_portions (food_id, unit_name, grams, is_default, sort_order) VALUES ($1, $2, $3, $4, $5)`,
        [id, unitName, g, Boolean(isDefault), isDefault ? 0 : order++]
      );
    }
    added += 1;
  }

  for (const dish of NEW_DISHES) {
    const exists = await client.query('SELECT 1 FROM foods WHERE name = $1 LIMIT 1', [dish.name]);
    if (exists.rows.length) continue;
    const totals = [0, 0, 0, 0, 0, 0, 0];
    let grams = 0;
    for (const [part, g] of COMPOSITIONS[dish.name]) {
      const { rows } = await client.query(
        `SELECT serving_size::float8 AS s, calories::float8, carbs::float8, protein::float8, fat::float8,
                COALESCE(fiber, 0)::float8 AS fiber, COALESCE(sugar, 0)::float8 AS sugar, COALESCE(sodium, 0)::float8 AS sodium
         FROM foods WHERE name = $1 LIMIT 1`,
        [part]
      );
      if (!rows.length) continue;
      const f = rows[0];
      const k = g / f.s;
      [f.calories, f.carbs, f.protein, f.fat, f.fiber, f.sugar, f.sodium].forEach((v, i) => { totals[i] += v * k; });
      grams += g;
    }
    if (grams > 0) {
      await insertFood(client, dish.name, dish.category, grams, totals);
      added += 1;
    }
  }
  return added;
}

/** Gắn thành phần cho món chưa có (so theo tên). Trả về số món đã gắn. */
async function seedComponents(client) {
  let added = 0;
  for (const [dishName, parts] of Object.entries(COMPOSITIONS)) {
    const dish = await client.query('SELECT food_id FROM foods WHERE name = $1 ORDER BY created_at LIMIT 1', [dishName]);
    if (!dish.rows.length) continue;
    const dishId = dish.rows[0].food_id;
    const has = await client.query('SELECT 1 FROM food_components WHERE dish_id = $1 LIMIT 1', [dishId]);
    if (has.rows.length) continue;
    let order = 0;
    for (const [part, grams, unitName] of parts) {
      const comp = await client.query('SELECT food_id FROM foods WHERE name = $1 ORDER BY created_at LIMIT 1', [part]);
      if (!comp.rows.length) continue;
      await client.query(
        `INSERT INTO food_components (dish_id, component_id, grams, unit_name, sort_order)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
        [dishId, comp.rows[0].food_id, grams, unitName, order++]
      );
    }
    added += 1;
  }
  return added;
}

module.exports = { INGREDIENTS, COMPOSITIONS, NEW_DISHES, seedIngredients, seedComponents };
