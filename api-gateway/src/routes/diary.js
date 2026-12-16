'use strict';

/**
 * Nhật ký ăn theo khung giờ (kiểu Wao): mỗi ngày gồm các bữa theo lịch ăn cá nhân.
 *
 * GET    /api/diary?date=YYYY-MM-DD&time=HH:MM  -> nhật ký 1 ngày, nhóm theo bữa
 * POST   /api/diary/items                       -> thêm món vào bữa (tự tạo bữa nếu chưa có)
 * DELETE /api/diary/items/:itemId               -> xóa món
 * POST   /api/diary/copy                        -> lặp lại món của ngày khác (vd. hôm qua)
 * GET    /api/diary/recent                      -> món dùng gần đây (thêm nhanh)
 */

const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');
const { COMPONENTS_JSON } = require('../db/foodSql');
const nutrition = require('../services/nutrition');
const { createNutritionAlerts } = require('./meals');

router.use(authMiddleware);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function bad(res, message, code = 'INVALID_INPUT') {
  return res.status(400).json({ error: { message, code } });
}

function round(n, d = 0) {
  const f = 10 ** d;
  return Math.round(Number(n || 0) * f) / f;
}

/**
 * Lấy lịch ăn của người dùng (lịch đã lưu, hoặc lịch mẫu theo nhịp sinh hoạt / giờ hành chính).
 */
async function loadSchedule(db, userId) {
  const { rows } = await db.query(
    `SELECT p.meal_schedule, p.chronotype, g.target_calories::float8 AS target_calories,
            g.target_carbs::float8 AS target_carbs, g.target_protein::float8 AS target_protein,
            g.target_fat::float8 AS target_fat
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.user_id
     LEFT JOIN goals g ON g.user_id = u.user_id
     WHERE u.user_id = $1`,
    [userId]
  );
  const row = rows[0] || {};
  let slots = null;
  if (Array.isArray(row.meal_schedule)) {
    const normalized = nutrition.normalizeSchedule(row.meal_schedule);
    if (!normalized.error) slots = normalized.slots;
  }
  if (!slots) {
    const template = nutrition.CHRONOTYPES[row.chronotype] || nutrition.CHRONOTYPES.office;
    slots = template.slots.map((s) => ({ ...s }));
  }
  const target = row.target_calories || null;
  return {
    slots: slots.map((s) => ({
      ...s,
      targetCalories: target ? round((target * s.share) / 10) * 10 : null
    })),
    goals: target
      ? {
        calories: target,
        carbs: row.target_carbs,
        protein: row.target_protein,
        fat: row.target_fat
      }
      : null
  };
}

/**
 * Bữa cũ (tạo trước khi có lịch ăn) chưa có slot -> gán vào bữa cùng loại đầu tiên.
 */
function slotOfMeal(meal, slots) {
  if (meal.slot && slots.some((s) => s.key === meal.slot)) return meal.slot;
  const sameType = slots.find((s) => s.mealType === meal.meal_type);
  return (sameType || slots[slots.length - 1]).key;
}

async function buildDay(db, userId, date, time) {
  const { slots, goals } = await loadSchedule(db, userId);

  const { rows } = await db.query(
    `SELECT m.meal_id, m.meal_type, m.slot,
            mi.item_id, mi.quantity::float8 AS grams, mi.portion_label,
            mi.created_at,
            f.food_id, f.name, f.serving_size::float8 AS serving_size,
            f.calories::float8 AS calories, f.carbs::float8 AS carbs,
            f.protein::float8 AS protein, f.fat::float8 AS fat
     FROM meals m
     LEFT JOIN meal_items mi ON mi.meal_id = m.meal_id
     LEFT JOIN foods f ON f.food_id = mi.food_id
     WHERE m.user_id = $1 AND m.date = $2
     ORDER BY mi.created_at`,
    [userId, date]
  );

  const groups = new Map(slots.map((s) => [s.key, { ...s, items: [], calories: 0, carbs: 0, protein: 0, fat: 0 }]));
  const totals = { calories: 0, carbs: 0, protein: 0, fat: 0 };

  for (const row of rows) {
    if (!row.item_id) continue;
    const key = slotOfMeal(row, slots);
    const group = groups.get(key);
    const ratio = row.grams / (row.serving_size || 100);
    const item = {
      itemId: row.item_id,
      foodId: row.food_id,
      name: row.name,
      grams: round(row.grams),
      portionLabel: row.portion_label || `${round(row.grams)} g`,
      calories: round(row.calories * ratio),
      carbs: round(row.carbs * ratio, 1),
      protein: round(row.protein * ratio, 1),
      fat: round(row.fat * ratio, 1)
    };
    group.items.push(item);
    for (const k of Object.keys(totals)) {
      group[k] += item[k];
      totals[k] += item[k];
    }
  }

  const meals = [...groups.values()].map((g) => ({
    ...g,
    calories: round(g.calories),
    carbs: round(g.carbs, 1),
    protein: round(g.protein, 1),
    fat: round(g.fat, 1)
  }));

  const today = nutrition.toDateString(new Date());
  const current = time && nutrition.isValidTime(time) ? nutrition.currentSlot(slots, time) : null;

  return {
    date,
    isToday: date === today,
    currentSlot: current ? current.key : slots[0].key,
    goals,
    totals: {
      calories: round(totals.calories),
      carbs: round(totals.carbs, 1),
      protein: round(totals.protein, 1),
      fat: round(totals.fat, 1)
    },
    remaining: goals ? round(goals.calories - totals.calories) : null,
    meals
  };
}

async function recalcMeal(db, mealId) {
  await db.query(
    `UPDATE meals m SET
       total_calories = COALESCE(t.cal, 0),
       total_carbs = COALESCE(t.carbs, 0),
       total_protein = COALESCE(t.protein, 0),
       total_fat = COALESCE(t.fat, 0)
     FROM (
       SELECT
         SUM(f.calories * mi.quantity / NULLIF(f.serving_size, 0)) AS cal,
         SUM(f.carbs * mi.quantity / NULLIF(f.serving_size, 0)) AS carbs,
         SUM(f.protein * mi.quantity / NULLIF(f.serving_size, 0)) AS protein,
         SUM(f.fat * mi.quantity / NULLIF(f.serving_size, 0)) AS fat
       FROM meal_items mi JOIN foods f ON f.food_id = mi.food_id
       WHERE mi.meal_id = $1
     ) t
     WHERE m.meal_id = $1`,
    [mealId]
  );
}

async function findOrCreateMeal(db, userId, date, slot) {
  const existing = await db.query(
    `SELECT meal_id FROM meals
     WHERE user_id = $1 AND date = $2 AND (slot = $3 OR (slot IS NULL AND meal_type = $4))
     ORDER BY (slot = $3) DESC NULLS LAST, created_at
     LIMIT 1`,
    [userId, date, slot.key, slot.mealType]
  );
  if (existing.rows.length) {
    await db.query(`UPDATE meals SET slot = $2 WHERE meal_id = $1 AND slot IS NULL`, [existing.rows[0].meal_id, slot.key]);
    return existing.rows[0].meal_id;
  }
  const created = await db.query(
    `INSERT INTO meals (user_id, meal_type, date, slot) VALUES ($1, $2, $3, $4) RETURNING meal_id`,
    [userId, slot.mealType, date, slot.key]
  );
  return created.rows[0].meal_id;
}

function formatServings(servings) {
  return String(round(servings, 2)).replace('.', ',');
}

// GET /api/diary
router.get('/', async (req, res, next) => {
  try {
    const date = req.query.date || nutrition.toDateString(new Date());
    if (!isValidDate(date)) return bad(res, 'Ngày phải có dạng YYYY-MM-DD', 'INVALID_DATE');
    return res.json(await buildDay(pool, req.user.userId, date, req.query.time));
  } catch (error) {
    next(error);
  }
});

// POST /api/diary/items
// { date, slot, foodId, portionId?, servings? (mặc định 1), grams? (nhập tay), time? }
router.post('/items', async (req, res, next) => {
  const { date, slot: slotKey, foodId, portionId, time } = req.body || {};
  const servings = req.body?.servings == null ? 1 : Number(req.body.servings);
  const gramsInput = req.body?.grams == null ? null : Number(req.body.grams);

  if (!isValidDate(date)) return bad(res, 'Ngày phải có dạng YYYY-MM-DD', 'INVALID_DATE');
  if (typeof slotKey !== 'string' || !slotKey) return bad(res, 'Chưa chọn bữa ăn', 'MISSING_SLOT');
  if (!UUID.test(String(foodId || ''))) return bad(res, 'Mã món ăn không hợp lệ', 'INVALID_FOOD_ID');
  if (portionId != null && !UUID.test(String(portionId))) return bad(res, 'Khẩu phần không hợp lệ', 'INVALID_PORTION');
  if (!Number.isFinite(servings) || servings <= 0 || servings > 10) {
    return bad(res, 'Số phần phải lớn hơn 0 và không quá 10', 'INVALID_SERVINGS');
  }
  if (gramsInput != null && (!Number.isFinite(gramsInput) || gramsInput <= 0 || gramsInput > 3000)) {
    return bad(res, 'Khối lượng phải từ 1 đến 3000 g', 'INVALID_QUANTITY');
  }

  // Thêm theo thành phần: mỗi thành phần thành một dòng trong nhật ký
  const components = req.body?.components;
  if (components != null) {
    if (!Array.isArray(components) || components.length === 0 || components.length > 12) {
      return bad(res, 'Danh sách thành phần phải có từ 1 đến 12 mục', 'INVALID_COMPONENTS');
    }
    for (const c of components) {
      const g = Number(c?.grams);
      if (!UUID.test(String(c?.foodId || ''))) return bad(res, 'Mã thành phần không hợp lệ', 'INVALID_FOOD_ID');
      if (!Number.isFinite(g) || g <= 0 || g > 3000) return bad(res, 'Khối lượng thành phần phải từ 1 đến 3000 g', 'INVALID_QUANTITY');
    }
  }

  const client = await pool.connect();
  try {
    const { slots } = await loadSchedule(client, req.user.userId);
    const slot = slots.find((s) => s.key === slotKey);
    if (!slot) return bad(res, 'Bữa ăn không có trong lịch ăn của bạn', 'INVALID_SLOT');

    if (components != null) {
      const dish = await client.query('SELECT name FROM foods WHERE food_id = $1 AND (created_by IS NULL OR created_by = $2)', [foodId, req.user.userId]);
      if (!dish.rows.length) {
        return res.status(404).json({ error: { message: 'Không tìm thấy món ăn', code: 'FOOD_NOT_FOUND' } });
      }
      const ids = components.map((c) => c.foodId);
      const found = await client.query('SELECT food_id, name FROM foods WHERE food_id = ANY($1::uuid[]) AND (created_by IS NULL OR created_by = $2)', [ids, req.user.userId]);
      const names = new Map(found.rows.map((r) => [r.food_id, r.name]));
      if (ids.some((id) => !names.has(id))) {
        return res.status(404).json({ error: { message: 'Không tìm thấy thành phần', code: 'FOOD_NOT_FOUND' } });
      }
      const dishName = dish.rows[0].name;
      await client.query('BEGIN');
      const mealId = await findOrCreateMeal(client, req.user.userId, date, slot);
      for (const c of components) {
        const g = round(Number(c.grams), 1);
        const unit = typeof c.label === 'string' && c.label.trim() ? c.label.trim().slice(0, 40) : `${round(g)} g`;
        await client.query(
          `INSERT INTO meal_items (meal_id, food_id, quantity, unit, portion_label)
           VALUES ($1, $2, $3, 'g', $4)`,
          [mealId, c.foodId, g, `${unit} · ${dishName}`.slice(0, 60)]
        );
      }
      await recalcMeal(client, mealId);
      await createNutritionAlerts(client, req.user.userId, date);
      await client.query('COMMIT');
      const day = await buildDay(pool, req.user.userId, date, time);
      return res.status(201).json({
        message: `Đã thêm ${dishName} theo ${components.length} thành phần`,
        day
      });
    }

    const foodResult = await client.query(
      `SELECT food_id, name, serving_size::float8 AS serving_size FROM foods
       WHERE food_id = $1 AND (created_by IS NULL OR created_by = $2)`,
      [foodId, req.user.userId]
    );
    if (!foodResult.rows.length) {
      return res.status(404).json({ error: { message: 'Không tìm thấy món ăn', code: 'FOOD_NOT_FOUND' } });
    }
    const food = foodResult.rows[0];

    let grams;
    let label;
    if (gramsInput != null) {
      grams = gramsInput;
      label = `${round(gramsInput)} g`;
    } else {
      let portion = null;
      if (portionId) {
        const p = await client.query(
          `SELECT unit_name, grams::float8 AS grams FROM food_portions WHERE portion_id = $1 AND food_id = $2`,
          [portionId, foodId]
        );
        portion = p.rows[0] || null;
        if (!portion) return bad(res, 'Khẩu phần không thuộc món này', 'INVALID_PORTION');
      } else {
        const p = await client.query(
          `SELECT unit_name, grams::float8 AS grams FROM food_portions
           WHERE food_id = $1 ORDER BY is_default DESC, sort_order LIMIT 1`,
          [foodId]
        );
        portion = p.rows[0] || { unit_name: `1 phần (${round(food.serving_size)} g)`, grams: food.serving_size };
      }
      grams = round(portion.grams * servings, 1);
      label = servings === 1 ? portion.unit_name : `${formatServings(servings)} x ${portion.unit_name}`;
    }

    if (grams >= 6000) return bad(res, 'Khối lượng quá lớn', 'INVALID_QUANTITY');

    await client.query('BEGIN');
    const mealId = await findOrCreateMeal(client, req.user.userId, date, slot);
    const item = await client.query(
      `INSERT INTO meal_items (meal_id, food_id, quantity, unit, portion_label)
       VALUES ($1, $2, $3, 'g', $4) RETURNING item_id`,
      [mealId, foodId, grams, label]
    );
    await recalcMeal(client, mealId);
    await createNutritionAlerts(client, req.user.userId, date);
    await client.query('COMMIT');

    const day = await buildDay(pool, req.user.userId, date, time);
    return res.status(201).json({
      message: `Đã thêm ${food.name} (${label})`,
      itemId: item.rows[0].item_id,
      day
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

// DELETE /api/diary/items/:itemId
router.delete('/items/:itemId', async (req, res, next) => {
  const { itemId } = req.params;
  if (!UUID.test(itemId)) return bad(res, 'Mã món không hợp lệ', 'INVALID_ITEM_ID');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(
      `SELECT mi.meal_id, TO_CHAR(m.date, 'YYYY-MM-DD') AS date
       FROM meal_items mi JOIN meals m ON m.meal_id = mi.meal_id
       WHERE mi.item_id = $1 AND m.user_id = $2
       FOR UPDATE OF m`,
      [itemId, req.user.userId]
    );
    if (!found.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: { message: 'Không tìm thấy món trong nhật ký', code: 'ITEM_NOT_FOUND' } });
    }
    const { meal_id: mealId, date } = found.rows[0];
    await client.query('DELETE FROM meal_items WHERE item_id = $1', [itemId]);
    await recalcMeal(client, mealId);
    await client.query('COMMIT');

    return res.json({ message: 'Đã xóa món', day: await buildDay(pool, req.user.userId, date, req.query.time) });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

// POST /api/diary/copy  { fromDate, toDate, slot? }
router.post('/copy', async (req, res, next) => {
  const { fromDate, toDate, slot: slotKey, time } = req.body || {};
  if (!isValidDate(fromDate) || !isValidDate(toDate)) return bad(res, 'Ngày phải có dạng YYYY-MM-DD', 'INVALID_DATE');
  if (fromDate === toDate) return bad(res, 'Ngày nguồn và ngày đích phải khác nhau', 'SAME_DATE');

  const client = await pool.connect();
  try {
    const source = await buildDay(client, req.user.userId, fromDate);
    const { slots } = await loadSchedule(client, req.user.userId);
    const groups = source.meals.filter((m) => (!slotKey || m.key === slotKey) && m.items.length);

    if (!groups.length) {
      return bad(res, slotKey ? 'Bữa này của ngày đó chưa có món nào' : 'Ngày đó chưa có món nào để lặp lại', 'NOTHING_TO_COPY');
    }

    await client.query('BEGIN');
    let count = 0;
    for (const group of groups) {
      const slot = slots.find((s) => s.key === group.key);
      const mealId = await findOrCreateMeal(client, req.user.userId, toDate, slot);
      for (const item of group.items) {
        await client.query(
          `INSERT INTO meal_items (meal_id, food_id, quantity, unit, portion_label) VALUES ($1, $2, $3, 'g', $4)`,
          [mealId, item.foodId, item.grams, item.portionLabel]
        );
        count += 1;
      }
      await recalcMeal(client, mealId);
    }
    await createNutritionAlerts(client, req.user.userId, toDate);
    await client.query('COMMIT');

    return res.status(201).json({
      message: `Đã thêm ${count} món`,
      day: await buildDay(pool, req.user.userId, toDate, time)
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

// GET /api/diary/recent?limit=12&slot=breakfast
router.get('/recent', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 30);
    const { rows } = await pool.query(
      `WITH used AS (
         SELECT mi.food_id,
                MAX(mi.created_at) AS last_used,
                COUNT(*) AS times,
                (ARRAY_AGG(mi.portion_label ORDER BY mi.created_at DESC))[1] AS last_label,
                (ARRAY_AGG(mi.quantity ORDER BY mi.created_at DESC))[1] AS last_grams,
                BOOL_OR(m.slot = $3) AS in_slot
         FROM meal_items mi JOIN meals m ON m.meal_id = mi.meal_id
         WHERE m.user_id = $1
         GROUP BY mi.food_id
       )
       SELECT f.food_id AS "foodId", f.name, f.category,
              f.serving_size::float8 AS "servingSize",
              f.calories::float8 AS calories, f.carbs::float8 AS carbs,
              f.protein::float8 AS protein, f.fat::float8 AS fat,
              u.times::int AS times, u.last_label AS "lastPortion", u.last_grams::float8 AS "lastGrams",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'portionId', p.portion_id, 'unitName', p.unit_name,
                  'grams', p.grams::float8, 'isDefault', p.is_default
                ) ORDER BY p.sort_order)
                FROM food_portions p WHERE p.food_id = f.food_id
              ), '[]'::json) AS portions,
              ${COMPONENTS_JSON}
       FROM used u JOIN foods f ON f.food_id = u.food_id
       ORDER BY COALESCE(u.in_slot, FALSE) DESC, u.last_used DESC
       LIMIT $2`,
      [req.user.userId, limit, req.query.slot || '']
    );

    // Người mới chưa có lịch sử: gợi ý món phổ biến theo loại bữa
    let suggested = [];
    if (rows.length < 6) {
      const { slots } = await loadSchedule(pool, req.user.userId);
      const slot = slots.find((s) => s.key === req.query.slot);
      const names = POPULAR[slot ? slot.mealType : 'lunch'];
      const sug = await pool.query(
        `SELECT f.food_id AS "foodId", f.name, f.category,
                f.serving_size::float8 AS "servingSize",
                f.calories::float8 AS calories, f.carbs::float8 AS carbs,
                f.protein::float8 AS protein, f.fat::float8 AS fat,
                COALESCE((
                  SELECT json_agg(json_build_object(
                    'portionId', p.portion_id, 'unitName', p.unit_name,
                    'grams', p.grams::float8, 'isDefault', p.is_default
                  ) ORDER BY p.sort_order)
                  FROM food_portions p WHERE p.food_id = f.food_id
                ), '[]'::json) AS portions,
                ${COMPONENTS_JSON}
         FROM foods f
         WHERE f.name = ANY($1::text[])
         ORDER BY array_position($1::text[], f.name::text)`,
        [names]
      );
      const have = new Set(rows.map((r) => r.foodId));
      suggested = sug.rows.filter((r) => !have.has(r.foodId));
    }

    return res.json({ results: rows, suggested });
  } catch (error) {
    next(error);
  }
});

const POPULAR = {
  breakfast: ['Phở bò', 'Bánh mì thịt', 'Bún bò Huế', 'Bánh cuốn', 'Bánh mì pate', 'Cháo gà', 'Bánh bao', 'Sữa đậu nành'],
  lunch: ['Cơm trắng', 'Thịt kho trứng', 'Canh chua cá', 'Rau muống xào', 'Cơm tấm', 'Bún chả', 'Cá kho tộ', 'Đậu hũ sốt cà'],
  dinner: ['Cơm trắng', 'Canh rau ngót thịt băm', 'Cá kho tộ', 'Rau cải luộc', 'Gà rang gừng', 'Đậu hũ sốt cà', 'Trứng chiên', 'Bún riêu'],
  snack: ['Sữa chua', 'Sữa đậu nành', 'Chè đậu đen', 'Sinh tố bơ', 'Bánh bao', 'Nước mía', 'Gỏi cuốn', 'Bánh flan / Caramel']
};

module.exports = router;
module.exports.buildDay = buildDay;
