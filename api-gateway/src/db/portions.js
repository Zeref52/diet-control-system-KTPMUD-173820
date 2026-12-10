'use strict';

/**
 * Sinh khẩu phần quen thuộc (bát, đĩa, ổ, cốc...) cho mỗi món từ tên + nhóm món.
 * Khẩu phần mặc định = serving_size của món (giá trị dinh dưỡng trong CSDL tính theo serving_size).
 */

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');
}

// Quy tắc theo tên món (ưu tiên trước nhóm món)
const NAME_RULES = [
  { test: /^banh mi/, unit: 'ổ', countable: true },
  { test: /^banh bao|^banh pia|^banh gio|^banh bo|^banh tet|^banh chung/, unit: 'cái', countable: true },
  { test: /^sua chua/, unit: 'hộp', countable: true },
  { test: /^banh flan/, unit: 'cái', countable: true },
  { test: /^trung/, unit: 'phần (2 quả)', countable: false },
  { test: /^goi cuon|^cha gio|^nem/, unit: 'phần', countable: false },
  { test: /^bun cha|^bun thit nuong|^bun dau|^bun tron|^banh cuon|^banh uot|^banh hoi|^com tam|^cao lau/, unit: 'suất', countable: false },
  { test: /^com trang|^com gao lut/, unit: 'bát', countable: false },
  { test: /^com|^xoi/, unit: 'đĩa', countable: false },
  { test: /^che|^nuoc|^sinh to|^sua/, unit: 'cốc', countable: true },
  { test: /^khoai tay chien/, unit: 'phần', countable: false }
];

const CATEGORY_RULES = {
  'mon nuoc': { unit: 'bát', countable: false },
  chao: { unit: 'bát', countable: false },
  canh: { unit: 'bát', countable: false },
  com: { unit: 'đĩa', countable: false },
  'mon kho': { unit: 'suất', countable: false },
  'mon man': { unit: 'đĩa', countable: false },
  'mon xao': { unit: 'đĩa', countable: false },
  'mon rau': { unit: 'đĩa', countable: false },
  'mon chien': { unit: 'đĩa', countable: false },
  'trang mieng': { unit: 'phần', countable: false },
  'do uong': { unit: 'cốc', countable: true },
  'mon an vat': { unit: 'phần', countable: false }
};

function portionsFor(food) {
  const name = normalize(food.name);
  const category = normalize(food.category);
  const grams = Number(food.serving_size) || 100;

  const rule = NAME_RULES.find((r) => r.test.test(name))
    || CATEGORY_RULES[category]
    || { unit: 'phần', countable: false };

  const unit = rule.unit;
  const list = [
    { unitName: `1 ${unit}`, grams, isDefault: true, sortOrder: 1 },
    { unitName: `½ ${unit}`, grams: Math.round(grams * 0.5), isDefault: false, sortOrder: 0 }
  ];

  if (rule.countable) {
    list.push({ unitName: `2 ${unit}`, grams: grams * 2, isDefault: false, sortOrder: 2 });
  } else if (unit === 'bát' || unit === 'đĩa' || unit === 'suất') {
    list.push({ unitName: `1 ${unit} lớn`, grams: Math.round(grams * 1.5), isDefault: false, sortOrder: 2 });
  } else {
    list.push({ unitName: `2 ${unit}`, grams: grams * 2, isDefault: false, sortOrder: 2 });
  }

  return list;
}

/**
 * Bổ sung khẩu phần cho các món chưa có (an toàn khi chạy nhiều lần).
 */
async function seedPortions(client) {
  const { rows } = await client.query(
    `SELECT f.food_id, f.name, f.category, f.serving_size
     FROM foods f
     WHERE NOT EXISTS (SELECT 1 FROM food_portions p WHERE p.food_id = f.food_id)`
  );

  const params = [];
  for (const food of rows) {
    for (const p of portionsFor(food)) {
      params.push(food.food_id, p.unitName, p.grams, p.isDefault, p.sortOrder);
    }
  }

  // Chèn theo lô 300 dòng để nhanh khi chạy trên CSDL đám mây
  const BATCH = 300 * 5;
  for (let start = 0; start < params.length; start += BATCH) {
    const chunk = params.slice(start, start + BATCH);
    const placeholders = [];
    for (let j = 0; j < chunk.length; j += 5) {
      placeholders.push(`($${j + 1}, $${j + 2}, $${j + 3}, $${j + 4}, $${j + 5})`);
    }
    await client.query(
      `INSERT INTO food_portions (food_id, unit_name, grams, is_default, sort_order)
       VALUES ${placeholders.join(', ')}
       ON CONFLICT (food_id, unit_name) DO NOTHING`,
      chunk
    );
  }

  return rows.length;
}

module.exports = { portionsFor, seedPortions, normalize };
