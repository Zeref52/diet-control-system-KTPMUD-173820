const express = require('express');
const router = express.Router();

const { pool } = require('../db/database');

// GET /api/foods/search?q=phở&limit=20
router.get('/search', async (req, res) => {
  try {
    const { q, limit = 20 } = req.query;

    if (!q || !q.trim()) {
      return res.status(400).json({
        error: {
          message: 'Thiếu tham số q',
          code: 'MISSING_PARAM'
        }
      });
    }

    const parsedLimit = Number(limit);

    if (!Number.isInteger(parsedLimit) || parsedLimit <= 0) {
      return res.status(400).json({
        error: {
          message: 'limit phải là số nguyên dương',
          code: 'INVALID_LIMIT'
        }
      });
    }

    const result = await pool.query(
      `SELECT
        food_id AS "foodId",
        name,
        calories::float AS calories,
        carbs::float AS carbs,
        protein::float AS protein,
        fat::float AS fat
       FROM foods
       WHERE unaccent(name) ILIKE unaccent($1)
       ORDER BY name
       LIMIT $2`,
      [`%${q.trim()}%`, parsedLimit]
    );

    return res.status(200).json({
      query: q,
      total: result.rows.length,
      results: result.rows
    });

  } catch (error) {
    console.error('[Foods Search Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi tìm kiếm món ăn',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
});

// GET /api/foods/:foodId

router.get('/:foodId', async (req, res) => {
  try {
    const { foodId } = req.params;

    const result = await pool.query(
      `SELECT
        food_id AS "foodId",
        name,
        category,
        serving_size::float AS "servingSize",
        calories::float AS calories,
        carbs::float AS carbs,
        protein::float AS protein,
        fat::float AS fat,
        fiber::float AS fiber,
        sugar::float AS sugar,
        sodium::float AS sodium,
        is_verified AS "isVerified"
       FROM foods
       WHERE food_id = $1`,
      [foodId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy món ăn',
          code: 'FOOD_NOT_FOUND'
        }
      });
    }

    return res.status(200).json(result.rows[0]);

  } catch (error) {
    console.error('[Foods Detail Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi lấy thông tin món ăn',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
});

module.exports = router;
