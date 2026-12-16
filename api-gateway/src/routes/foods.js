const express = require('express');
const router = express.Router();

// Món cơ bản, hay ăn hằng ngày: ưu tiên lên đầu khi tìm kiếm
const STAPLE_FOODS = [
  'Cơm trắng', 'Phở bò', 'Bánh mì thịt', 'Bún chả', 'Cơm tấm', 'Bún bò Huế',
  'Trứng chiên', 'Rau muống xào', 'Canh chua cá', 'Thịt kho trứng', 'Sữa chua', 'Chuối'
];

const { pool } = require('../db/database');
const { COMPONENTS_JSON } = require('../db/foodSql');
const authMiddleware = require('../middleware/auth.middleware');

// Xem danh sách không cần đăng nhập; có token thì thấy thêm món mình tự thêm
router.use((req, res, next) => (req.headers.authorization ? authMiddleware(req, res, next) : next()));
const ownerId = (req) => (req.user && req.user.userId) || null;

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
    const mineOnly = req.query.mine === '1' && Boolean(ownerId(req));
    const offset = (parsedPage - 1) * parsedLimit;

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM foods
       WHERE ($1 = '' OR unaccent(name) ILIKE unaccent($2))
         AND (created_by IS NULL OR created_by = $3::uuid)
         AND ($4 = FALSE OR created_by = $3::uuid)`,
      [search, searchPattern, ownerId(req), mineOnly]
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
        is_verified AS "isVerified",
        (created_by IS NOT NULL) AS "isMine"
       FROM foods
       WHERE ($1 = '' OR unaccent(name) ILIKE unaccent($2))
         AND (created_by IS NULL OR created_by = $5::uuid)
         AND ($6 = FALSE OR created_by = $5::uuid)
       ORDER BY (created_by IS NULL), name ASC
       LIMIT $3 OFFSET $4`,
      [search, searchPattern, parsedLimit, offset, ownerId(req), mineOnly]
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
        ${COMPONENTS_JSON},
        (f.created_by IS NOT NULL) AS "isMine"
       FROM foods f
       LEFT JOIN (
         SELECT food_id, COUNT(*) AS uses FROM meal_items GROUP BY food_id
       ) u ON u.food_id = f.food_id
       WHERE unaccent(f.name) ILIKE unaccent($1)
         AND (f.created_by IS NULL OR f.created_by = $5::uuid)
       ORDER BY
         CASE WHEN unaccent(f.name) ILIKE unaccent($2) THEN 0 ELSE 1 END,
         COALESCE(array_position($4::text[], f.name::text), 999),
         COALESCE(u.uses, 0) DESC,
         length(f.name),
         f.name
       LIMIT $3`,
      [`%${term}%`, `${term}%`, Math.min(parsedLimit, 50), STAPLE_FOODS, ownerId(req)]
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
        is_verified AS "isVerified",
        (created_by IS NOT NULL) AS "isMine"
       FROM foods
       WHERE food_id = $1 AND (created_by IS NULL OR created_by = $2::uuid)`,
      [foodId, ownerId(req)]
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

// ---------------------------------------------------------------------------
// Món người dùng tự thêm: chỉ người tạo nhìn thấy, đánh dấu "chưa xác minh"
// ---------------------------------------------------------------------------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES = ['Món tự thêm', 'Món nước', 'Món khô', 'Cơm', 'Món mặn', 'Món xào', 'Món chiên',
  'Canh', 'Món rau', 'Cháo', 'Đồ uống', 'Món ăn vặt', 'Tráng miệng', 'Thành phần'];
const r1 = (v) => Math.round(Number(v) * 10) / 10;

function fail(res, status, message, code) {
  return res.status(status).json({ error: { message, code } });
}

function numberField(body, key, max, required = false) {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return required ? NaN : 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN;
}

async function loadFood(db, foodId, userId) {
  const { rows } = await db.query(
    `SELECT f.food_id AS "foodId", f.name, f.category,
            f.serving_size::float8 AS "servingSize", f.serving_unit AS "servingUnit",
            f.calories::float8 AS calories, f.carbs::float8 AS carbs, f.protein::float8 AS protein,
            f.fat::float8 AS fat, f.fiber::float8 AS fiber, f.sugar::float8 AS sugar, f.sodium::float8 AS sodium,
            f.is_verified AS "isVerified", (f.created_by IS NOT NULL) AS "isMine",
            COALESCE((
              SELECT json_agg(json_build_object('portionId', p.portion_id, 'unitName', p.unit_name,
                'grams', p.grams::float8, 'isDefault', p.is_default) ORDER BY p.sort_order)
              FROM food_portions p WHERE p.food_id = f.food_id
            ), '[]'::json) AS portions,
            ${COMPONENTS_JSON}
     FROM foods f WHERE f.food_id = $1 AND (f.created_by IS NULL OR f.created_by = $2::uuid)`,
    [foodId, userId]
  );
  return rows[0] || null;
}

// POST /api/foods  – tự thêm món: nhập số liệu, hoặc ghép từ thành phần có sẵn
router.post('/', async (req, res, next) => {
  if (!req.user) return fail(res, 401, 'Bạn cần đăng nhập', 'UNAUTHORIZED');
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 100) return fail(res, 400, 'Tên món phải từ 2 đến 100 ký tự', 'INVALID_NAME');
  const category = body.category == null || body.category === '' ? 'Món tự thêm' : String(body.category);
  if (!CATEGORIES.includes(category)) return fail(res, 400, 'Nhóm món không hợp lệ', 'INVALID_CATEGORY');
  const portionName = typeof body.portionName === 'string' && body.portionName.trim()
    ? body.portionName.trim().slice(0, 30) : '';

  const components = body.components;
  let values;
  let servingSize;
  let parts = [];
  const client = await pool.connect();
  try {
    if (components != null) {
      if (!Array.isArray(components) || components.length === 0 || components.length > 12) {
        return fail(res, 400, 'Danh sách thành phần phải có từ 1 đến 12 mục', 'INVALID_COMPONENTS');
      }
      for (const c of components) {
        const g = Number(c && c.grams);
        if (!UUID.test(String(c && c.foodId))) return fail(res, 400, 'Mã thành phần không hợp lệ', 'INVALID_FOOD_ID');
        if (!Number.isFinite(g) || g <= 0 || g > 3000) return fail(res, 400, 'Khối lượng thành phần phải từ 1 đến 3000 g', 'INVALID_QUANTITY');
      }
      const ids = [...new Set(components.map((c) => c.foodId))];
      if (ids.length !== components.length) return fail(res, 400, 'Mỗi thành phần chỉ chọn một lần', 'DUPLICATE_COMPONENT');
      const found = await client.query(
        `SELECT food_id, serving_size::float8 AS s, calories::float8 AS calories, carbs::float8 AS carbs,
                protein::float8 AS protein, fat::float8 AS fat, COALESCE(fiber, 0)::float8 AS fiber,
                COALESCE(sugar, 0)::float8 AS sugar, COALESCE(sodium, 0)::float8 AS sodium
         FROM foods WHERE food_id = ANY($1::uuid[]) AND (created_by IS NULL OR created_by = $2::uuid)`,
        [ids, req.user.userId]
      );
      const byId = new Map(found.rows.map((r) => [r.food_id, r]));
      if (ids.some((id) => !byId.has(id))) return fail(res, 404, 'Không tìm thấy thành phần', 'FOOD_NOT_FOUND');
      values = { calories: 0, carbs: 0, protein: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 };
      servingSize = 0;
      for (const c of components) {
        const f = byId.get(c.foodId);
        const k = Number(c.grams) / f.s;
        for (const key of Object.keys(values)) values[key] += f[key] * k;
        servingSize += Number(c.grams);
        parts.push({
          foodId: c.foodId,
          grams: r1(c.grams),
          label: typeof c.label === 'string' && c.label.trim() ? c.label.trim().slice(0, 50) : `${r1(c.grams)} g`,
        });
      }
      if (servingSize > 3000) return fail(res, 400, 'Tổng khối lượng không quá 3000 g', 'INVALID_QUANTITY');
    } else {
      servingSize = numberField(body, 'servingSize', 3000, true);
      if (!(servingSize > 0)) return fail(res, 400, 'Khối lượng 1 khẩu phần phải từ 1 đến 3000 g', 'INVALID_SERVING');
      values = {
        calories: numberField(body, 'calories', 5000, true),
        carbs: numberField(body, 'carbs', 1000),
        protein: numberField(body, 'protein', 1000),
        fat: numberField(body, 'fat', 1000),
        fiber: numberField(body, 'fiber', 500),
        sugar: numberField(body, 'sugar', 1000),
        sodium: numberField(body, 'sodium', 20000),
      };
      const badKey = Object.keys(values).find((k) => Number.isNaN(values[k]));
      if (badKey) {
        return fail(res, 400, badKey === 'calories'
          ? 'Calo phải từ 0 đến 5000 kcal'
          : 'Đạm, tinh bột, chất béo phải là số không âm và hợp lý', 'INVALID_NUTRITION');
      }
    }

    const dup = await client.query(
      `SELECT 1 FROM foods
       WHERE lower(unaccent(name)) = lower(unaccent($1)) AND (created_by IS NULL OR created_by = $2::uuid)
       LIMIT 1`,
      [name, req.user.userId]
    );
    if (dup.rows.length) return fail(res, 409, `Đã có món "${name}" trong danh sách`, 'FOOD_EXISTS');

    await client.query('BEGIN');
    const ins = await client.query(
      `INSERT INTO foods (name, category, serving_size, serving_unit, calories, carbs, protein, fat, fiber, sugar, sodium, is_verified, created_by)
       VALUES ($1, $2, $3, 'g', $4, $5, $6, $7, $8, $9, $10, FALSE, $11) RETURNING food_id`,
      [name, category, r1(servingSize), r1(values.calories), r1(values.carbs), r1(values.protein), r1(values.fat),
        r1(values.fiber), r1(values.sugar), r1(values.sodium), req.user.userId]
    );
    const foodId = ins.rows[0].food_id;
    const g = r1(servingSize);
    const main = portionName ? (/^\d/.test(portionName) ? portionName : `1 ${portionName}`) : `1 phần (${g} g)`;
    const half = /^1 /.test(main) ? `½ ${main.slice(2)}` : `½ phần (${r1(g / 2)} g)`;
    await client.query(
      `INSERT INTO food_portions (food_id, unit_name, grams, is_default, sort_order)
       VALUES ($1, $2, $3, TRUE, 0), ($1, $4, $5, FALSE, 1)
       ON CONFLICT DO NOTHING`,
      [foodId, main.slice(0, 40), g, half.slice(0, 40), r1(g / 2)]
    );
    for (const [i, p] of parts.entries()) {
      await client.query(
        `INSERT INTO food_components (dish_id, component_id, grams, unit_name, sort_order) VALUES ($1, $2, $3, $4, $5)`,
        [foodId, p.foodId, p.grams, p.label, i]
      );
    }
    await client.query('COMMIT');
    const food = await loadFood(pool, foodId, req.user.userId);
    return res.status(201).json({ message: `Đã thêm món "${name}"`, food });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});

// DELETE /api/foods/:foodId – chỉ xóa được món mình tự thêm và chưa ghi vào nhật ký
router.delete('/:foodId', async (req, res, next) => {
  if (!req.user) return fail(res, 401, 'Bạn cần đăng nhập', 'UNAUTHORIZED');
  const { foodId } = req.params;
  if (!UUID.test(foodId)) return fail(res, 400, 'Mã món ăn không hợp lệ', 'INVALID_FOOD_ID');
  try {
    const own = await pool.query('SELECT name FROM foods WHERE food_id = $1 AND created_by = $2', [foodId, req.user.userId]);
    if (!own.rows.length) return fail(res, 404, 'Không tìm thấy món bạn đã thêm', 'FOOD_NOT_FOUND');
    const used = await pool.query(
      `SELECT 1 FROM meal_items WHERE food_id = $1
       UNION ALL SELECT 1 FROM food_components WHERE component_id = $1 LIMIT 1`,
      [foodId]
    );
    if (used.rows.length) {
      return fail(res, 409, 'Món đã có trong nhật ký hoặc là thành phần của món khác nên không xóa được', 'FOOD_IN_USE');
    }
    await pool.query('DELETE FROM foods WHERE food_id = $1 AND created_by = $2', [foodId, req.user.userId]);
    return res.json({ message: `Đã xóa món "${own.rows[0].name}"` });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
