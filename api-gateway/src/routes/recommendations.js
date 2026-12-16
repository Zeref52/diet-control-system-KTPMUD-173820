const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');

const VALID_MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];

const MEAL_SHARES = {
  breakfast: 0.25,
  lunch: 0.35,
  dinner: 0.30,
  snack: 0.10
};

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function toNumber(value) {
  return Number(value || 0);
}

function calculateScore(food, budget) {
  const weights = {
    calories: 0.40,
    carbs: 0.20,
    protein: 0.25,
    fat: 0.15
  };

  let score = 0;

  for (const [key, weight] of Object.entries(weights)) {
    const target = Math.max(budget[key], 1);
    const actual = toNumber(food[key]);

    score += Math.abs(actual - target) / target * weight;
  }

  return score;
}

router.use(authMiddleware);

// GET /api/recommendations/meals
router.get('/meals', async (req, res) => {
  try {
    const { date, mealType } = req.query;
    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 8, 1),
      20
    );

    if (!isValidDate(date)) {
      return res.status(400).json({
        error: {
          message: 'date phải có định dạng YYYY-MM-DD hợp lệ',
          code: 'INVALID_DATE'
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

    const userId = req.user.userId;

    // 1. Lấy mục tiêu dinh dưỡng
    const goalResult = await pool.query(
      `SELECT
        target_calories,
        target_carbs,
        target_protein,
        target_fat
      FROM goals
      WHERE user_id = $1`,
      [userId]
    );

    if (goalResult.rows.length === 0) {
      return res.status(200).json({
        message: 'Bạn cần thiết lập mục tiêu dinh dưỡng trước khi nhận gợi ý.',
        hasGoals: false,
        recommendations: []
      });
    }

    const goal = goalResult.rows[0];

    const goals = {
      calories: toNumber(goal.target_calories),
      carbs: toNumber(goal.target_carbs),
      protein: toNumber(goal.target_protein),
      fat: toNumber(goal.target_fat)
    };

    // 2. Tính tổng dinh dưỡng đã tiêu thụ trong ngày
    const consumedResult = await pool.query(
      `SELECT
        COALESCE(SUM(total_calories), 0) AS calories,
        COALESCE(SUM(total_carbs), 0) AS carbs,
        COALESCE(SUM(total_protein), 0) AS protein,
        COALESCE(SUM(total_fat), 0) AS fat
      FROM meals
      WHERE user_id = $1 AND date = $2::date`,
      [userId, date]
    );

    const consumed = {
      calories: toNumber(consumedResult.rows[0].calories),
      carbs: toNumber(consumedResult.rows[0].carbs),
      protein: toNumber(consumedResult.rows[0].protein),
      fat: toNumber(consumedResult.rows[0].fat)
    };

    // 3. Tính lượng dinh dưỡng còn lại
    const remaining = {};

    for (const key of Object.keys(goals)) {
      remaining[key] = Math.max(0, goals[key] - consumed[key]);
    }

    // 4. Phân bổ ngân sách dinh dưỡng tham khảo cho bữa được chọn
    const share = MEAL_SHARES[mealType];

    const mealBudget = {};

    for (const key of Object.keys(remaining)) {
      mealBudget[key] = Number((remaining[key] * share).toFixed(2));
    }

    // 5. Lấy thực phẩm đã xác minh trong cơ sở dữ liệu
    const foodResult = await pool.query(
      `SELECT
        food_id AS "foodId",
        name,
        category,
        serving_size AS "servingSize",
        serving_unit AS "servingUnit",
        calories,
        carbs,
        protein,
        fat,
        fiber,
        sugar,
        sodium
      FROM foods
      WHERE is_verified = TRUE
        AND serving_size > 0
        AND COALESCE(category, '') <> 'Thành phần'
      ORDER BY name ASC`
    );

    // 6. Xếp hạng theo mức độ gần với ngân sách dinh dưỡng
    const rankedFoods = foodResult.rows
      .map(food => {
        const nutrition = {
          calories: toNumber(food.calories),
          carbs: toNumber(food.carbs),
          protein: toNumber(food.protein),
          fat: toNumber(food.fat)
        };

        return {
          ...food,
          servingSize: toNumber(food.servingSize),
          calories: nutrition.calories,
          carbs: nutrition.carbs,
          protein: nutrition.protein,
          fat: nutrition.fat,
          fiber: toNumber(food.fiber),
          sugar: toNumber(food.sugar),
          sodium: toNumber(food.sodium),
          score: calculateScore(nutrition, mealBudget)
        };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, limit)
      .map((food, index) => ({
        ...food,
        score: Number(food.score.toFixed(4)),
        rank: index + 1
      }));

    return res.status(200).json({
      message: 'Lấy gợi ý món ăn thành công',
      hasGoals: true,
      date,
      mealType,
      goals,
      consumed,
      remaining,
      mealBudget,
      recommendations: rankedFoods
    });
  } catch (error) {
    console.error('[Meal Recommendations Error]', error);

    return res.status(500).json({
      error: {
        message: 'Không thể tạo gợi ý món ăn',
        code: 'RECOMMENDATIONS_ERROR'
      }
    });
  }
});

module.exports = router;
