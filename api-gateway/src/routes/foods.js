const express = require('express');
const router = express.Router();

// Món cơ bản, hay ăn hằng ngày: ưu tiên lên đầu khi tìm kiếm
const STAPLE_FOODS = [
  'Cơm trắng', 'Phở bò', 'Bánh mì thịt', 'Bún chả', 'Cơm tấm', 'Bún bò Huế',
  'Trứng chiên', 'Rau muống xào', 'Canh chua cá', 'Thịt kho trứng', 'Sữa chua', 'Chuối'
];

const { pool } = require('../db/database');
const { COMPONENTS_JSON } = require('../db/foodSql');

// GET /api/foods?page=1&limit=150&q=phở
// Lấy danh sách thực phẩm, hỗ trợ tìm kiếm và phân trang.
router.get('/', async (req, res) => {
  try {
    const { q = '', page = 1, limit = 150 } = req.query;

    const parsedPage = Number(page);
    const parsedLimit = Number(limit);

    if (
      !Number.isInteger(parsedPage) ||
      parsedPage <= 0 ||
      !Number.isInteger(parsedLimit) ||
      parsedLimit <= 0 ||
      parsedLimit > 150
    ) {
      return res.status(400).json({
        error: {
          message: 'page phải là số nguyên dương và limit từ 1 đến 150',
          code: 'INVALID_PAGINATION',
        },
      });
    }

    const search = String(q).trim();
    const searchPattern = `%${search}%`;
    const offset = (parsedPage - 1) * parsedLimit;

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM foods
       WHERE ($1 = '' OR unaccent(name) ILIKE unaccent($2))`,
      [search, searchPattern]
    );

    const result = await pool.query(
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
        sodium,
        is_verified AS "isVerified"
       FROM foods
       WHERE ($1 = '' OR unaccent(name) ILIKE unaccent($2))
       ORDER BY name ASC
       LIMIT $3 OFFSET $4`,
      [search, searchPattern, parsedLimit, offset]
    );

    const total = countResult.rows[0].total;

    return res.status(200).json({
      query: search,
      total,
      page: parsedPage,
      limit: parsedLimit,
      totalPages: Math.ceil(total / parsedLimit),
      foods: result.rows,
    });
  } catch (error) {
    console.error('[Foods List Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi lấy danh sách thực phẩm',
        code: 'INTERNAL_SERVER_ERROR',
      },
    });
  }
});

// GET /api/foods/search?q=phở&limit=20
// Giữ nguyên API tìm kiếm cũ cho chức năng tạo bữa ăn.
router.get('/search', async (req, res) => {
  try {
    const { q, limit = 20 } = req.query;

    if (!q || !q.trim()) {
      return res.status(400).json({
        error: {
          message: 'Thiếu tham số q',
          code: 'MISSING_PARAM',
        },
      });
    }

    const parsedLimit = Number(limit);

    if (!Number.isInteger(parsedLimit) || parsedLimit <= 0) {
      return res.status(400).json({
        error: {
          message: 'limit phải là số nguyên dương',
          code: 'INVALID_LIMIT',
        },
      });
    }

    const term = q.trim().slice(0, 60);
    const result = await pool.query(
      `SELECT
        f.food_id AS "foodId",
        f.name,
        f.category,
        f.serving_size::float8 AS "servingSize",
        f.serving_unit AS "servingUnit",
        f.calories::float8 AS calories,
        f.carbs::float8 AS carbs,
        f.protein::float8 AS protein,
        f.fat::float8 AS fat,
        COALESCE((
          SELECT json_agg(json_build_object(
            'portionId', p.portion_id,
            'unitName', p.unit_name,
            'grams', p.grams::float8,
            'isDefault', p.is_default
          ) ORDER BY p.sort_order)
          FROM food_portions p WHERE p.food_id = f.food_id
        ), '[]'::json) AS portions,
        ${COMPONENTS_JSON}
       FROM foods f
       LEFT JOIN (
         SELECT food_id, COUNT(*) AS uses FROM meal_items GROUP BY food_id
       ) u ON u.food_id = f.food_id
       WHERE unaccent(f.name) ILIKE unaccent($1)
       ORDER BY
         CASE WHEN unaccent(f.name) ILIKE unaccent($2) THEN 0 ELSE 1 END,
         COALESCE(array_position($4::text[], f.name::text), 999),
         COALESCE(u.uses, 0) DESC,
         length(f.name),
         f.name
       LIMIT $3`,
      [`%${term}%`, `${term}%`, Math.min(parsedLimit, 50), STAPLE_FOODS]
    );
    return res.status(200).json({
      query: q,
      total: result.rows.length,
      results: result.rows,
    });
  } catch (error) {
    console.error('[Foods Search Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi tìm kiếm món ăn',
        code: 'INTERNAL_SERVER_ERROR',
      },
    });
  }
});

// GET /api/foods/:foodId
// Lấy thông tin chi tiết một thực phẩm.
router.get('/:foodId', async (req, res) => {
  try {
    const { foodId } = req.params;

    if (!/^[0-9a-f-]{36}$/i.test(foodId)) {
      return res.status(400).json({
        error: { message: 'Mã món ăn không hợp lệ', code: 'INVALID_FOOD_ID' },
      });
    }

    const result = await pool.query(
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
        sodium,
        is_verified AS "isVerified"
       FROM foods
       WHERE food_id = $1`,
      [foodId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy món ăn',
          code: 'FOOD_NOT_FOUND',
        },
      });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('[Foods Detail Error]', error);

    return res.status(500).json({
      error: {
        message: 'Lỗi khi lấy thông tin món ăn',
        code: 'INTERNAL_SERVER_ERROR',
      },
    });
  }
});

module.exports = router;
