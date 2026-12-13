import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/services/api";
import { PageMeta } from "@/components/shared/page-meta";

type MealType = "breakfast" | "lunch" | "dinner" | "snack";

interface Nutrition {
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
}

interface FoodRecommendation extends Nutrition {
  foodId: string;
  name: string;
  category: string;
  servingSize: number;
  servingUnit: "g" | "ml";
  fiber: number;
  sugar: number;
  sodium: number;
  rank: number;
}

interface RecommendationResponse {
  message?: string;
  hasGoals: boolean;
  goals?: Nutrition;
  consumed?: Nutrition;
  remaining?: Nutrition;
  recommendations: FoodRecommendation[];
}

interface Meal {
  mealId?: string;
  meal_id?: string;
  id?: string;
  mealType?: MealType;
  meal_type?: MealType;
  date: string;
}

interface MealsResponse {
  meals?: Meal[];
  data?: Meal[];
}

const mealOptions: { value: MealType; label: string; emoji: string }[] = [
  { value: "breakfast", label: "Bữa sáng", emoji: "🌅" },
  { value: "lunch", label: "Bữa trưa", emoji: "☀️" },
  { value: "dinner", label: "Bữa tối", emoji: "🌙" },
  { value: "snack", label: "Bữa phụ", emoji: "🍎" },
];

function getToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatNumber(value?: number) {
  return Number(value || 0).toLocaleString("vi-VN", {
    maximumFractionDigits: 1,
  });
}

function NutritionCard({
  title,
  value,
  target,
  unit,
}: {
  title: string;
  value: number;
  target?: number;
  unit: string;
}) {
  const progress =
    target && target > 0
      ? Math.min((value / target) * 100, 100)
      : 0;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
      <p className="text-sm text-gray-500 dark:text-gray-400">{title}</p>

      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-2xl font-bold text-gray-800 dark:text-white">
          {formatNumber(value)}
        </span>
        <span className="text-xs text-gray-500">{unit}</span>
      </div>

      {target !== undefined && target > 0 ? (
        <>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div
              className="h-full rounded-full bg-brand-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Mục tiêu: {formatNumber(target)} {unit}
          </p>
        </>
      ) : (
        <p className="mt-3 text-xs text-gray-400">
          Chưa thiết lập mục tiêu
        </p>
      )}
    </div>
  );
}

export default function MealRecommendationsPage() {
  const [date, setDate] = useState(getToday);
  const [mealType, setMealType] = useState<MealType>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("mealType");
    return (["breakfast", "lunch", "dinner", "snack"] as const).includes(fromUrl as MealType)
      ? (fromUrl as MealType)
      : "breakfast";
  });
  const [data, setData] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [addingFoodId, setAddingFoodId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadRecommendations = useCallback(async () => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const query = new URLSearchParams({
        date,
        mealType,
        limit: "8",
      });

      const result = await apiRequest<RecommendationResponse>(
        `/recommendations/meals?${query.toString()}`,
      );

      setData(result);
    } catch (err) {
      setData(null);
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách gợi ý món ăn.",
      );
    } finally {
      setLoading(false);
    }
  }, [date, mealType]);

  useEffect(() => {
    void loadRecommendations();
  }, [loadRecommendations]);

  async function addFood(food: FoodRecommendation) {
    setAddingFoodId(food.foodId);
    setError("");
    setSuccess("");

    try {
      // Tìm bữa ăn đã tồn tại trong ngày được chọn.
      const mealsResult = await apiRequest<Meal[] | MealsResponse>("/meals");

      const meals = Array.isArray(mealsResult)
        ? mealsResult
        : mealsResult.meals || mealsResult.data || [];

      const existingMeal = meals.find((meal) => {
        const currentMealType = meal.mealType || meal.meal_type;
        return (
          currentMealType === mealType &&
          String(meal.date).slice(0, 10) === date
        );
      });

      let mealId =
        existingMeal?.mealId ||
        existingMeal?.meal_id ||
        existingMeal?.id;

      // Nếu chưa có bữa ăn thì tạo mới.
      if (!mealId) {
        const created = await apiRequest<Record<string, unknown>>(
          "/meals",
          {
            method: "POST",
            body: JSON.stringify({ mealType, date }),
          },
        );

        const nestedMeal = created.meal as
          | Record<string, unknown>
          | undefined;

        mealId = (
          created.mealId ||
          created.meal_id ||
          created.id ||
          nestedMeal?.mealId ||
          nestedMeal?.meal_id ||
          nestedMeal?.id
        ) as string | undefined;
      }

      if (!mealId) {
        throw new Error(
          "Đã tạo hoặc tìm bữa ăn nhưng không nhận được mã bữa ăn. Cần kiểm tra phản hồi API /meals.",
        );
      }

      // Thêm thực phẩm vào bữa ăn theo khẩu phần trong cơ sở dữ liệu.
      await apiRequest(`/meals/${mealId}/items`, {
        method: "POST",
        body: JSON.stringify({
          foodId: food.foodId,
          quantity: food.servingSize,
          unit: food.servingUnit,
        }),
      });

      setSuccess(`Đã thêm "${food.name}" vào ${mealOptions.find((item) => item.value === mealType)?.label.toLowerCase()}.`);
      await loadRecommendations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể thêm món ăn. Vui lòng thử lại.",
      );
    } finally {
      setAddingFoodId("");
    }
  }

  const selectedMeal = mealOptions.find(
    (item) => item.value === mealType,
  );

  return (
    <div className="space-y-6">
      <PageMeta title="Hôm nay ăn gì? | DietCare" description="Gợi ý món theo lượng dinh dưỡng còn lại" />
      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
          Hôm nay ăn gì?
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Gợi ý món ăn dựa trên mục tiêu và lượng dinh dưỡng bạn đã ghi nhận.
        </p>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="recommendation-date"
              className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Ngày ăn
            </label>
            <input
              id="recommendation-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-800 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="recommendation-meal"
              className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Bạn muốn tìm món cho bữa nào?
            </label>
            <select
              id="recommendation-meal"
              value={mealType}
              onChange={(event) =>
                setMealType(event.target.value as MealType)
              }
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-800 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            >
              {mealOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.emoji} {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading && (
        <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-500 dark:border-gray-800 dark:bg-white/[0.03]">
          Đang tìm món ăn phù hợp...
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-900 dark:bg-red-900/10">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700 dark:border-green-900 dark:bg-green-900/10 dark:text-green-400">
          {success}
        </div>
      )}

      {!loading && data && !data.hasGoals && (
        <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-5 text-sm text-yellow-800 dark:border-yellow-900 dark:bg-yellow-900/10 dark:text-yellow-300">
          Bạn chưa thiết lập mục tiêu dinh dưỡng. Hãy vào mục{" "}
          <strong>Thiết lập mục tiêu</strong> trước khi nhận gợi ý món ăn.
        </div>
      )}

      {!loading && data?.hasGoals && (
        <>
          <div>
            <h2 className="mb-3 text-lg font-semibold text-gray-800 dark:text-white">
              Dinh dưỡng trong ngày
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <NutritionCard
                title="Calo đã ăn"
                value={data.consumed?.calories || 0}
                target={data.goals?.calories}
                unit="kcal"
              />
              <NutritionCard
                title="Tinh bột đã ăn"
                value={data.consumed?.carbs || 0}
                target={data.goals?.carbs}
                unit="g"
              />
              <NutritionCard
                title="Đạm đã ăn"
                value={data.consumed?.protein || 0}
                target={data.goals?.protein}
                unit="g"
              />
              <NutritionCard
                title="Chất béo đã ăn"
                value={data.consumed?.fat || 0}
                target={data.goals?.fat}
                unit="g"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
              Lượng dinh dưỡng còn lại
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Số liệu được tính từ mục tiêu trừ đi lượng đã ghi nhận trong ngày.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
              <div>
                <p className="text-xs text-gray-500">Calo</p>
                <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                  {formatNumber(data.remaining?.calories)} kcal
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Tinh bột</p>
                <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                  {formatNumber(data.remaining?.carbs)} g
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Đạm</p>
                <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                  {formatNumber(data.remaining?.protein)} g
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Chất béo</p>
                <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                  {formatNumber(data.remaining?.fat)} g
                </p>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
                  {selectedMeal?.emoji} Gợi ý cho {selectedMeal?.label.toLowerCase()}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Các món được xếp hạng theo mức độ phù hợp với ngân sách dinh dưỡng tham khảo.
                </p>
              </div>

              <button
                onClick={() => void loadRecommendations()}
                disabled={loading}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/[0.05]"
              >
                Tải lại gợi ý
              </button>
            </div>

            {data.recommendations.length === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500 dark:border-gray-800 dark:bg-white/[0.03]">
                Chưa tìm thấy món ăn phù hợp trong cơ sở dữ liệu.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.recommendations.map((food) => (
                  <div
                    key={food.foodId}
                    className="flex flex-col rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
                          Gợi ý #{food.rank}
                        </span>
                        <h3 className="mt-3 text-lg font-semibold text-gray-800 dark:text-white">
                          {food.name}
                        </h3>
                        <p className="mt-1 text-xs text-gray-500">
                          {food.category || "Thực phẩm"}
                        </p>
                      </div>
                      <span className="text-2xl">🍽️</span>
                    </div>

                    <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/50">
                      <p className="text-xs text-gray-500">Khẩu phần gợi ý</p>
                      <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                        {formatNumber(food.servingSize)} {food.servingUnit}
                      </p>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                      <div>
                        <p className="text-xs text-gray-500">Calo</p>
                        <p className="mt-1 font-medium text-gray-800 dark:text-white">
                          {formatNumber(food.calories)} kcal
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Tinh bột</p>
                        <p className="mt-1 font-medium text-gray-800 dark:text-white">
                          {formatNumber(food.carbs)} g
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Đạm</p>
                        <p className="mt-1 font-medium text-gray-800 dark:text-white">
                          {formatNumber(food.protein)} g
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Chất béo</p>
                        <p className="mt-1 font-medium text-gray-800 dark:text-white">
                          {formatNumber(food.fat)} g
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Chất xơ</p>
                        <p className="mt-1 font-medium text-gray-800 dark:text-white">
                          {formatNumber(food.fiber)} g
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Natri</p>
                        <p className="mt-1 font-medium text-gray-800 dark:text-white">
                          {formatNumber(food.sodium)} mg
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => void addFood(food)}
                      disabled={Boolean(addingFoodId)}
                      className="mt-5 w-full rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {addingFoodId === food.foodId
                        ? "Đang thêm..."
                        : "Thêm vào bữa ăn"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
