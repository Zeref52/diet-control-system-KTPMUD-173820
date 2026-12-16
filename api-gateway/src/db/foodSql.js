'use strict';

/**
 * Đoạn SQL trả về danh sách thành phần của món f (dùng trong SELECT ... FROM foods f).
 * Mỗi thành phần kèm số gram trong 1 khẩu phần món và dinh dưỡng tương ứng.
 */
const COMPONENTS_JSON = `COALESCE((
  SELECT json_agg(json_build_object(
    'foodId', c.food_id,
    'name', c.name,
    'grams', fc.grams::float8,
    'unitName', fc.unit_name,
    'calories', ROUND((c.calories * fc.grams / NULLIF(c.serving_size, 0))::numeric, 1)::float8,
    'carbs', ROUND((c.carbs * fc.grams / NULLIF(c.serving_size, 0))::numeric, 1)::float8,
    'protein', ROUND((c.protein * fc.grams / NULLIF(c.serving_size, 0))::numeric, 1)::float8,
    'fat', ROUND((c.fat * fc.grams / NULLIF(c.serving_size, 0))::numeric, 1)::float8
  ) ORDER BY fc.sort_order)
  FROM food_components fc JOIN foods c ON c.food_id = fc.component_id
  WHERE fc.dish_id = f.food_id
), '[]'::json) AS components`;

module.exports = { COMPONENTS_JSON };
