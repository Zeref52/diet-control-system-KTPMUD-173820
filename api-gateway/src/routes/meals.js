const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');

const VALID_MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const VALID_UNITS = ['g', 'ml'];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

router.use(authMiddleware);

// POST /api/meals
// Tạo bữa ăn mới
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
          message: 'mealType phải là breakfast, lunch, dinner hoặc snack',
          code: 'INVALID_MEAL_TYPE'
        }
      });
    }

    // Kiểm tra ngày YYYY-MM-DD
    let validDate = false;

if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
  const parsedDate = new Date(`${date}T00:00:00.000Z`);

  validDate =
    !Number.isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === date;
}

if (!validDate) {
  return res.status(400).json({
    error: {
      message: 'date phải là ngày hợp lệ theo định dạng YYYY-MM-DD',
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

// POST /api/meals/:mealId/items
// Thêm món ăn và tự động tính dinh dưỡng
router.post('/:mealId/items', async (req, res) => {
  const { mealId } = req.params;
  const { foodId, quantity, unit = 'g' } = req.body;

  // Kiểm tra mealId
  if (!UUID_REGEX.test(mealId)) {
    return res.status(400).json({
      error: {
        message: 'mealId không hợp lệ',
        code: 'INVALID_MEAL_ID'
      }
    });
  }

  // Kiểm tra foodId và quantity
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
    quantity <= 0
  ) {
    return res.status(400).json({
      error: {
        message: 'quantity phải là số hữu hạn lớn hơn 0',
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

    // Kiểm tra bữa ăn và quyền sở hữu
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

    // Lấy thông tin dinh dưỡng và đơn vị của món ăn
    const foodResult = await client.query(
      `SELECT
         food_id,
         name,
         serving_size,
         serving_unit,
         calories,
         carbs,
         protein,
         fat
       FROM foods
       WHERE food_id = $1`,
      [foodId]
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

    // Kiểm tra đơn vị nhập có trùng với đơn vị của món ăn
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

    // Tính dinh dưỡng theo số lượng thực tế
    const ratio = quantity / servingSize;

    const addedNutrition = {
      calories: Number((Number(food.calories || 0) * ratio).toFixed(2)),
      carbs: Number((Number(food.carbs || 0) * ratio).toFixed(2)),
      protein: Number((Number(food.protein || 0) * ratio).toFixed(2)),
      fat: Number((Number(food.fat || 0) * ratio).toFixed(2))
    };

    // Lưu món ăn vào meal_items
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

    // Cộng dinh dưỡng vào tổng của bữa ăn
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

// GET /api/meals - Lấy danh sách bữa ăn của người dùng
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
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


// GET /api/meals/:mealId
// Lấy chi tiết một bữa ăn và danh sách món ăn
router.get('/:mealId', async (req, res) => {
  try {
    const { mealId } = req.params;

    // Kiểm tra định dạng UUID
    if (!UUID_REGEX.test(mealId)) {
      return res.status(400).json({
        error: {
          message: 'mealId không hợp lệ',
          code: 'INVALID_MEAL_ID'
        }
      });
    }

  // Lấy thông tin bữa ăn và kiểm tra quyền sở hữu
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

  // Lấy danh sách món ăn trong bữa
    const itemsResult = await pool.query(
      `SELECT
         mi.item_id AS "itemId",
         mi.food_id AS "foodId",
         f.name AS "foodName",
         mi.quantity,
         mi.unit,
         ROUND(
           (f.calories * mi.quantity / NULLIF(f.serving_size, 0))::numeric,
           2
         ) AS calories,
         ROUND(
           (f.carbs * mi.quantity / NULLIF(f.serving_size, 0))::numeric,
           2
         ) AS carbs,
         ROUND(
           (f.protein * mi.quantity / NULLIF(f.serving_size, 0))::numeric,
           2
         ) AS protein,
         ROUND(
           (f.fat * mi.quantity / NULLIF(f.serving_size, 0))::numeric,
           2
         ) AS fat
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


// DELETE /api/meals/:mealId/items/:itemId
// Xóa món ăn và cập nhật lại tổng dinh dưỡng
router.delete('/:mealId/items/:itemId', async (req, res) => {
  const { mealId, itemId } = req.params;

  // Kiểm tra UUID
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

    // Kiểm tra bữa ăn và quyền sở hữu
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

    // Lấy thông tin món ăn cần xóa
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

    // Tính lại dinh dưỡng của món cần xóa
    const ratio = quantity / servingSize;

    const removedNutrition = {
      calories: Number((Number(item.calories || 0) * ratio).toFixed(2)),
      carbs: Number((Number(item.carbs || 0) * ratio).toFixed(2)),
      protein: Number((Number(item.protein || 0) * ratio).toFixed(2)),
      fat: Number((Number(item.fat || 0) * ratio).toFixed(2))
    };

    // Xóa món ăn
    await client.query(
      `DELETE FROM meal_items
       WHERE item_id = $1 AND meal_id = $2`,
      [itemId, mealId]
    );

    // Trừ dinh dưỡng khỏi tổng bữa ăn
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
