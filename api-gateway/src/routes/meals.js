
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');

const VALID_MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const VALID_UNITS = ['g', 'ml'];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

router.use(authMiddleware);

// =====================================================
// TỰ ĐỘNG TẠO CẢNH BÁO DINH DƯỠNG
// =====================================================

async function createNutritionAlerts(client, userId, date) {
  await client.query(
    `SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))`,
    [userId, date]
  );

  const goalResult = await client.query(
    `SELECT
       target_calories,
       target_carbs,
       target_protein,
       target_fat,
       target_fiber
     FROM goals
     WHERE user_id = $1
     LIMIT 1`,
    [userId]
  );

  if (goalResult.rows.length === 0) return;

  const goals = goalResult.rows[0];

  const dailyResult = await client.query(
    `SELECT
       COALESCE(SUM(f.calories * mi.quantity / NULLIF(f.serving_size, 0)), 0) AS calories,
       COALESCE(SUM(f.carbs * mi.quantity / NULLIF(f.serving_size, 0)), 0) AS carbs,
       COALESCE(SUM(f.protein * mi.quantity / NULLIF(f.serving_size, 0)), 0) AS protein,
       COALESCE(SUM(f.fat * mi.quantity / NULLIF(f.serving_size, 0)), 0) AS fat,
       COALESCE(SUM(f.fiber * mi.quantity / NULLIF(f.serving_size, 0)), 0) AS fiber
     FROM meals m
     JOIN meal_items mi ON mi.meal_id = m.meal_id
     JOIN foods f ON f.food_id = mi.food_id
     WHERE m.user_id = $1
       AND m.date = $2`,
    [userId, date]
  );

  const totals = dailyResult.rows[0];

  const nutrients = [
    {
      key: 'calories',
      label: 'Calo',
      total: Number(totals.calories),
      target: Number(goals.target_calories),
      unit: 'kcal',
      type: 'over_calories'
    },
    {
      key: 'carbs',
      label: 'Carbohydrate',
      total: Number(totals.carbs),
      target: Number(goals.target_carbs),
      unit: 'g',
      type: 'over_carbs'
    },
    {
      key: 'protein',
      label: 'Protein',
      total: Number(totals.protein),
      target: Number(goals.target_protein),
      unit: 'g',
      type: 'over_carbs'
    },
    {
      key: 'fat',
      label: 'Chất béo',
      total: Number(totals.fat),
      target: Number(goals.target_fat),
      unit: 'g',
      type: 'over_carbs'
    },
    {
      key: 'fiber',
      label: 'Chất xơ',
      total: Number(totals.fiber),
      target: goals.target_fiber == null
        ? null
        : Number(goals.target_fiber),
      unit: 'g',
      type: 'over_carbs'
    }
  ];

  for (const nutrient of nutrients) {
    if (
      nutrient.target === null ||
      !Number.isFinite(nutrient.target) ||
      nutrient.target <= 0 ||
      !Number.isFinite(nutrient.total) ||
      nutrient.total <= nutrient.target
    ) {
      continue;
    }

    const title = `Vượt mục tiêu ${nutrient.label}`;

    const message =
      `Ngày ${date}: Bạn đã nạp ${nutrient.total.toFixed(2)} ${nutrient.unit}, ` +
      `vượt mục tiêu ${nutrient.target.toFixed(2)} ${nutrient.unit}.`;

    // Mỗi chất chỉ có một cảnh báo trong ngày: đã có thì cập nhật số liệu mới
    const updated = await client.query(
      `UPDATE alerts
       SET message = $4
       WHERE user_id = $1 AND title = $2 AND message LIKE $3`,
      [userId, title, `Ngày ${date}:%`, message]
    );

    if (updated.rowCount === 0) {
      await client.query(
        `INSERT INTO alerts (user_id, type, title, message, is_read)
         VALUES ($1, $2, $3, $4, FALSE)`,
        [userId, nutrient.type, title, message]
      );
    }
  }
}

// =====================================================
// POST /api/meals - TẠO BỮA ĂN
// =====================================================

router.post('/', async (req, res) => {
  try {
    const { mealType, date } = req.body;

    if (!mealType || !date) {
      return res.status(400).json({
        error: {
          message: 'mealType và date là bắt buộc',
          code: 'MISSING_FIELDS'
        }
      });
    }

    if (!VALID_MEAL_TYPES.includes(mealType)) {
      return res.status(400).json({
        error: {
          message: 'mealType không hợp lệ',
          code: 'INVALID_MEAL_TYPE'
        }
      });
    }

    let validDate = false;

    if (
      typeof date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
      const parsedDate = new Date(`${date}T00:00:00.000Z`);

      validDate =
        !Number.isNaN(parsedDate.getTime()) &&
        parsedDate.toISOString().slice(0, 10) === date;
    }

    if (!validDate) {
      return res.status(400).json({
        error: {
          message: 'date phải có định dạng YYYY-MM-DD hợp lệ',
          code: 'INVALID_DATE'
        }
      });
    }

    const result = await pool.query(
      `INSERT INTO meals (user_id, meal_type, date)
       VALUES ($1, $2, $3)
       RETURNING
         meal_id AS "mealId",
         user_id AS "userId",
         meal_type AS "mealType",
         date,
         total_calories AS "totalCalories",
         total_carbs AS "totalCarbs",
         total_protein AS "totalProtein",
         total_fat AS "totalFat"`,
      [req.user.userId, mealType, date]
    );

    return res.status(201).json({
      message: 'Tạo bữa ăn thành công',
      ...result.rows[0],
      items: []
    });
  } catch (error) {
    console.error('[Create Meal Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi tạo bữa ăn',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
});

// =====================================================
// POST /api/meals/:mealId/items - THÊM MÓN ĂN
// =====================================================

router.post('/:mealId/items', async (req, res) => {
  const { mealId } = req.params;
  const { foodId, quantity, unit = 'g' } = req.body;

  if (!UUID_REGEX.test(mealId)) {
    return res.status(400).json({
      error: {
        message: 'mealId không hợp lệ',
        code: 'INVALID_MEAL_ID'
      }
    });
  }

  if (!foodId || quantity == null) {
    return res.status(400).json({
      error: {
        message: 'foodId và quantity là bắt buộc',
        code: 'MISSING_FIELDS'
      }
    });
  }

  if (!UUID_REGEX.test(foodId)) {
    return res.status(400).json({
      error: {
        message: 'foodId không hợp lệ',
        code: 'INVALID_FOOD_ID'
      }
    });
  }

  if (
    typeof quantity !== 'number' ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    quantity >= 6000
  ) {
    return res.status(400).json({
      error: {
        message: 'quantity phải là số lớn hơn 0 và nhỏ hơn 6000',
        code: 'INVALID_QUANTITY'
      }
    });
  }

  if (!VALID_UNITS.includes(unit)) {
    return res.status(400).json({
      error: {
        message: 'unit chỉ được phép là g hoặc ml',
        code: 'INVALID_UNIT'
      }
    });
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const mealResult = await client.query(
      `SELECT
         meal_id,
         TO_CHAR(date, 'YYYY-MM-DD') AS meal_date
       FROM meals
       WHERE meal_id = $1 AND user_id = $2
       FOR UPDATE`,
      [mealId, req.user.userId]
    );

    if (mealResult.rows.length === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(404).json({
        error: {
          message: 'Không tìm thấy bữa ăn',
          code: 'MEAL_NOT_FOUND'
        }
      });
    }

    const foodResult = await client.query(
      `SELECT
         food_id,
         name,
         serving_size,
         serving_unit,
         calories,
         carbs,
         protein,
         fat,
         fiber
       FROM foods
       WHERE food_id = $1 AND (created_by IS NULL OR created_by = $2)`,
      [foodId, req.user.userId]
    );

    if (foodResult.rows.length === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(404).json({
        error: {
          message: 'Không tìm thấy món ăn',
          code: 'FOOD_NOT_FOUND'
        }
      });
    }

    const food = foodResult.rows[0];

    if (unit !== food.serving_unit) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(400).json({
        error: {
          message: `Món ${food.name} sử dụng đơn vị ${food.serving_unit}`,
          code: 'UNIT_MISMATCH',
          expectedUnit: food.serving_unit,
          receivedUnit: unit
        }
      });
    }

    const servingSize = Number(food.serving_size);

    if (!Number.isFinite(servingSize) || servingSize <= 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(400).json({
        error: {
          message: 'Món ăn chưa có serving_size hợp lệ',
          code: 'INVALID_SERVING_SIZE'
        }
      });
    }

    const ratio = quantity / servingSize;

    const addedNutrition = {
      calories: Number((Number(food.calories || 0) * ratio).toFixed(2)),
      carbs: Number((Number(food.carbs || 0) * ratio).toFixed(2)),
      protein: Number((Number(food.protein || 0) * ratio).toFixed(2)),
      fat: Number((Number(food.fat || 0) * ratio).toFixed(2)),
      fiber: Number((Number(food.fiber || 0) * ratio).toFixed(2))
    };

    const itemResult = await client.query(
      `INSERT INTO meal_items (meal_id, food_id, quantity, unit)
       VALUES ($1, $2, $3, $4)
       RETURNING
         item_id AS "itemId",
         meal_id AS "mealId",
         food_id AS "foodId",
         quantity,
         unit`,
      [mealId, foodId, quantity, unit]
    );

    const totalResult = await client.query(
      `UPDATE meals
       SET
         total_calories = total_calories + $1,
         total_carbs = total_carbs + $2,
         total_protein = total_protein + $3,
         total_fat = total_fat + $4
       WHERE meal_id = $5
       RETURNING
         total_calories AS "totalCalories",
         total_carbs AS "totalCarbs",
         total_protein AS "totalProtein",
         total_fat AS "totalFat"`,
      [
        addedNutrition.calories,
        addedNutrition.carbs,
        addedNutrition.protein,
        addedNutrition.fat,
        mealId
      ]
    );

    await createNutritionAlerts(
      client,
      req.user.userId,
      mealResult.rows[0].meal_date
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return res.status(201).json({
      message: 'Thêm món thành công',
      item: {
        ...itemResult.rows[0],
        foodName: food.name
      },
      addedNutrition,
      ...totalResult.rows[0]
    });
  } catch (error) {
    if (transactionStarted) {
      await client.query('ROLLBACK');
    }

    console.error('[Add Meal Item Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi thêm món ăn vào bữa ăn',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  } finally {
    client.release();
  }
});

// =====================================================
// GET /api/meals - DANH SÁCH BỮA ĂN
// =====================================================

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         meal_id AS "mealId",
         user_id AS "userId",
         meal_type AS "mealType",
         TO_CHAR(date, 'YYYY-MM-DD') AS date,
         total_calories AS "totalCalories",
         total_carbs AS "totalCarbs",
         total_protein AS "totalProtein",
         total_fat AS "totalFat",
         created_at AS "createdAt"
       FROM meals
       WHERE user_id = $1
       ORDER BY date DESC, created_at DESC`,
      [req.user.userId]
    );

    return res.status(200).json({
      total: result.rows.length,
      meals: result.rows
    });
  } catch (error) {
    console.error('[Get Meals Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi lấy danh sách bữa ăn',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
});

// =====================================================
// GET /api/meals/:mealId - CHI TIẾT BỮA ĂN
// =====================================================

router.get('/:mealId', async (req, res) => {
  try {
    const { mealId } = req.params;

    if (!UUID_REGEX.test(mealId)) {
      return res.status(400).json({
        error: {
          message: 'mealId không hợp lệ',
          code: 'INVALID_MEAL_ID'
        }
      });
    }

    const mealResult = await pool.query(
      `SELECT
         meal_id AS "mealId",
         user_id AS "userId",
         meal_type AS "mealType",
         date,
         total_calories AS "totalCalories",
         total_carbs AS "totalCarbs",
         total_protein AS "totalProtein",
         total_fat AS "totalFat",
         created_at AS "createdAt"
       FROM meals
       WHERE meal_id = $1 AND user_id = $2`,
      [mealId, req.user.userId]
    );

    if (mealResult.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy bữa ăn',
          code: 'MEAL_NOT_FOUND'
        }
      });
    }

    const itemsResult = await pool.query(
      `SELECT
         mi.item_id AS "itemId",
         mi.food_id AS "foodId",
         f.name AS "foodName",
         mi.quantity,
         mi.unit,
         ROUND((f.calories * mi.quantity / NULLIF(f.serving_size, 0))::numeric, 2) AS calories,
         ROUND((f.carbs * mi.quantity / NULLIF(f.serving_size, 0))::numeric, 2) AS carbs,
         ROUND((f.protein * mi.quantity / NULLIF(f.serving_size, 0))::numeric, 2) AS protein,
         ROUND((f.fat * mi.quantity / NULLIF(f.serving_size, 0))::numeric, 2) AS fat,
         ROUND((f.fiber * mi.quantity / NULLIF(f.serving_size, 0))::numeric, 2) AS fiber
       FROM meal_items mi
       JOIN foods f ON mi.food_id = f.food_id
       WHERE mi.meal_id = $1
       ORDER BY mi.created_at ASC`,
      [mealId]
    );

    return res.status(200).json({
      message: 'Lấy chi tiết bữa ăn thành công',
      meal: {
        ...mealResult.rows[0],
        items: itemsResult.rows
      }
    });
  } catch (error) {
    console.error('[Get Meal Detail Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi lấy chi tiết bữa ăn',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
});

// =====================================================
// DELETE /api/meals/:mealId/items/:itemId - XÓA MÓN ĂN
// =====================================================

router.delete('/:mealId/items/:itemId', async (req, res) => {
  const { mealId, itemId } = req.params;

  if (!UUID_REGEX.test(mealId)) {
    return res.status(400).json({
      error: {
        message: 'mealId không hợp lệ',
        code: 'INVALID_MEAL_ID'
      }
    });
  }

  if (!UUID_REGEX.test(itemId)) {
    return res.status(400).json({
      error: {
        message: 'itemId không hợp lệ',
        code: 'INVALID_ITEM_ID'
      }
    });
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query('BEGIN');
    transactionStarted = true;

    const mealResult = await client.query(
      `SELECT meal_id
       FROM meals
       WHERE meal_id = $1 AND user_id = $2
       FOR UPDATE`,
      [mealId, req.user.userId]
    );

    if (mealResult.rows.length === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(404).json({
        error: {
          message: 'Không tìm thấy bữa ăn',
          code: 'MEAL_NOT_FOUND'
        }
      });
    }

    const itemResult = await client.query(
      `SELECT
         mi.item_id,
         mi.food_id,
         mi.quantity,
         mi.unit,
         f.name,
         f.serving_size,
         f.calories,
         f.carbs,
         f.protein,
         f.fat
       FROM meal_items mi
       JOIN foods f ON mi.food_id = f.food_id
       WHERE mi.item_id = $1 AND mi.meal_id = $2`,
      [itemId, mealId]
    );

    if (itemResult.rows.length === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return res.status(404).json({
        error: {
          message: 'Không tìm thấy món ăn trong bữa ăn',
          code: 'MEAL_ITEM_NOT_FOUND'
        }
      });
    }

    const item = itemResult.rows[0];

    const servingSize = Number(item.serving_size);
    const quantity = Number(item.quantity);

    if (
      !Number.isFinite(servingSize) ||
      servingSize <= 0 ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      throw new Error('Dữ liệu dinh dưỡng không hợp lệ');
    }

    const ratio = quantity / servingSize;

    const removedNutrition = {
      calories: Number((Number(item.calories || 0) * ratio).toFixed(2)),
      carbs: Number((Number(item.carbs || 0) * ratio).toFixed(2)),
      protein: Number((Number(item.protein || 0) * ratio).toFixed(2)),
      fat: Number((Number(item.fat || 0) * ratio).toFixed(2))
    };

    await client.query(
      `DELETE FROM meal_items
       WHERE item_id = $1 AND meal_id = $2`,
      [itemId, mealId]
    );

    const totalResult = await client.query(
      `UPDATE meals
       SET
         total_calories = GREATEST(0, total_calories - $1),
         total_carbs = GREATEST(0, total_carbs - $2),
         total_protein = GREATEST(0, total_protein - $3),
         total_fat = GREATEST(0, total_fat - $4)
       WHERE meal_id = $5
       RETURNING
         total_calories AS "totalCalories",
         total_carbs AS "totalCarbs",
         total_protein AS "totalProtein",
         total_fat AS "totalFat"`,
      [
        removedNutrition.calories,
        removedNutrition.carbs,
        removedNutrition.protein,
        removedNutrition.fat,
        mealId
      ]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return res.status(200).json({
      message: 'Xóa món ăn thành công',
      removedItem: {
        itemId: item.item_id,
        foodId: item.food_id,
        foodName: item.name,
        quantity: item.quantity,
        unit: item.unit
      },
      removedNutrition,
      ...totalResult.rows[0]
    });
  } catch (error) {
    if (transactionStarted) {
      await client.query('ROLLBACK');
    }

    console.error('[Delete Meal Item Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi xóa món ăn khỏi bữa ăn',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  } finally {
    if (client) {
      client.release();
    }
  }
});

module.exports = router;

module.exports.createNutritionAlerts = createNutritionAlerts;
