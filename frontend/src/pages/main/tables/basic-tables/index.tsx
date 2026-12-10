
import { useEffect, useState } from "react";
import { PageMeta } from "@/components/shared/page-meta";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { apiRequest } from "@/services/api";

type MealType = "breakfast" | "lunch" | "dinner" | "snack";

type Food = {
  foodId: string;
  name: string;
  servingSize: number;
  servingUnit: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
};

type Meal = {
  mealId: string;
  mealType: MealType;
  date: string;
  totalCalories: number;
  totalCarbs: number;
  totalProtein: number;
  totalFat: number;
  createdAt?: string;
};

type MealItem = {
  itemId: string;
  foodId: string;
  foodName: string;
  quantity: number;
  unit: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
};

type MealsResponse = {
  total: number;
  meals: Meal[];
};

type FoodSearchResponse = {
  query: string;
  total: number;
  results: Food[];
};

type MealDetailResponse = {
  message: string;
  meal: Meal & { items: MealItem[] };
};

const mealOptions: {
  value: MealType;
  label: string;
  icon: string;
}[] = [
  { value: "breakfast", label: "Bữa sáng", icon: "🌅" },
  { value: "lunch", label: "Bữa trưa", icon: "🍱" },
  { value: "dinner", label: "Bữa tối", icon: "🌙" },
  { value: "snack", label: "Bữa phụ", icon: "🍎" },
];

function todayString() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMealLabel(type: MealType) {
  return mealOptions.find((item) => item.value === type)?.label ?? type;
}

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString("vi-VN", {
    maximumFractionDigits: 2,
  });
}

export default function BasicTablesPage() {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [selectedMealId, setSelectedMealId] = useState("");
  const [selectedMeal, setSelectedMeal] =
    useState<(Meal & { items: MealItem[] }) | null>(null);

  const [mealType, setMealType] = useState<MealType>("breakfast");
  const [foods, setFoods] = useState<Food[]>([]);
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);

  const [searchText, setSearchText] = useState("");
  const [quantity, setQuantity] = useState("100");

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadMeals() {
    const data = await apiRequest<MealsResponse>("/meals");

    const todayMeals = (data.meals || []).filter(
      (meal) => meal.date?.slice(0, 10) === todayString(),
    );

    setMeals(todayMeals);
  }

  async function loadMealDetail(mealId: string) {
    const data = await apiRequest<MealDetailResponse>(
      `/meals/${mealId}`,
    );

    setSelectedMeal(data.meal);
    setSelectedMealId(mealId);
  }

  useEffect(() => {
    async function initialize() {
      try {
        setLoading(true);
        setError("");
        await loadMeals();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải lịch sử ăn uống.",
        );
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, []);

  async function createMeal() {
    try {
      setSaving(true);
      setError("");
      setMessage("");

      const data = await apiRequest<{ mealId: string }>(
        "/meals",
        {
          method: "POST",
          body: JSON.stringify({
            mealType,
            date: todayString(),
          }),
        },
      );

      await loadMeals();
      await loadMealDetail(data.mealId);

      setMessage("Tạo bữa ăn thành công!");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tạo bữa ăn.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function searchFoods(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!searchText.trim()) {
      setError("Hãy nhập tên món ăn cần tìm.");
      return;
    }

    try {
      setSearching(true);
      setError("");
      setFoods([]);
      setSelectedFood(null);

      const data = await apiRequest<FoodSearchResponse>(
        `/foods/search?q=${encodeURIComponent(searchText.trim())}&limit=20`,
      );

      setFoods(data.results || []);

      if (!data.results?.length) {
        setMessage("Không tìm thấy món ăn phù hợp.");
      } else {
        setMessage(`Tìm thấy ${data.results.length} món ăn.`);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tìm kiếm món ăn.",
      );
    } finally {
      setSearching(false);
    }
  }

  function chooseFood(food: Food) {
    setSelectedFood(food);
    setQuantity(String(food.servingSize || 100));
    setError("");
    setMessage(`Đã chọn ${food.name}.`);
  }

  async function addFood() {
    if (!selectedMealId) {
      setError("Hãy tạo hoặc chọn một bữa ăn trước.");
      return;
    }

    if (!selectedFood) {
      setError("Hãy chọn món ăn trước.");
      return;
    }

    const amount = Number(quantity);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Số lượng phải lớn hơn 0.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      await apiRequest(
        `/meals/${selectedMealId}/items`,
        {
          method: "POST",
          body: JSON.stringify({
            foodId: selectedFood.foodId,
            quantity: amount,
            unit: selectedFood.servingUnit,
          }),
        },
      );

      await loadMealDetail(selectedMealId);
      await loadMeals();

      setSelectedFood(null);
      setQuantity("100");
      setMessage("Thêm món ăn và lưu dữ liệu thành công!");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể thêm món ăn.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeFood(itemId: string) {
    if (!selectedMealId) return;

    try {
      setSaving(true);
      setError("");
      setMessage("");

      await apiRequest(
        `/meals/${selectedMealId}/items/${itemId}`,
        { method: "DELETE" },
      );

      await loadMealDetail(selectedMealId);
      await loadMeals();

      setMessage("Đã xóa món ăn khỏi bữa.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể xóa món ăn.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageMeta
        title="Lịch sử ăn uống | Diet Control"
        description="Ghi nhận và quản lý các bữa ăn hằng ngày"
      />

      <PageBreadcrumb pageTitle="Lịch sử ăn uống" />

      <div>
        <h2 className="text-2xl font-semibold text-gray-800 dark:text-white">
          Ghi nhận bữa ăn
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Theo dõi các món ăn và thành phần dinh dưỡng trong ngày.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-700">
          {message}
        </div>
      )}

      {/* Tạo bữa ăn */}
      <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white">
          1. Tạo bữa ăn hôm nay
        </h3>

        <div className="flex flex-wrap gap-3">
          {mealOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setMealType(option.value)}
              className={`rounded-lg border px-4 py-3 text-sm font-medium ${
                mealType === option.value
                  ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"
                  : "border-gray-200 text-gray-700 dark:border-gray-700 dark:text-gray-300"
              }`}
            >
              {option.icon} {option.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={createMeal}
          disabled={saving}
          className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? "Đang xử lý..." : "Tạo bữa ăn"}
        </button>
      </section>

      {/* Danh sách bữa ăn */}
      <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white">
          2. Bữa ăn trong ngày
        </h3>

        {loading ? (
          <p className="text-sm text-gray-500">Đang tải dữ liệu...</p>
        ) : meals.length === 0 ? (
          <p className="text-sm text-gray-500">
            Chưa có bữa ăn nào được ghi nhận hôm nay.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {meals.map((meal) => (
              <button
                key={meal.mealId}
                type="button"
                onClick={() => {
                  loadMealDetail(meal.mealId).catch((err) =>
                    setError(
                      err instanceof Error
                        ? err.message
                        : "Không thể tải chi tiết bữa ăn.",
                    ),
                  );
                }}
                className={`rounded-lg border p-4 text-left ${
                  selectedMealId === meal.mealId
                    ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10"
                    : "border-gray-200 dark:border-gray-700"
                }`}
              >
                <p className="font-semibold text-gray-800 dark:text-white">
                  {getMealLabel(meal.mealType)}
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  {formatNumber(meal.totalCalories)} kcal
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Protein: {formatNumber(meal.totalProtein)}g ·
                  Carbs: {formatNumber(meal.totalCarbs)}g ·
                  Fat: {formatNumber(meal.totalFat)}g
                </p>
                <p className="mt-2 text-xs font-medium text-blue-600">
                  Chọn bữa ăn này
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Tìm kiếm món ăn */}
      <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white">
          3. Tìm kiếm và thêm món ăn
        </h3>

        <form
          onSubmit={searchFoods}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Nhập tên món ăn, ví dụ: Phở bò..."
            className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-transparent px-4 py-3 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-700 dark:text-white"
          />

          <button
            type="submit"
            disabled={searching}
            className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {searching ? "Đang tìm..." : "Tìm món ăn"}
          </button>
        </form>

        {foods.length > 0 && (
          <div className="mt-4 space-y-2">
            {foods.map((food) => (
              <button
                key={food.foodId}
                type="button"
                onClick={() => chooseFood(food)}
                className={`w-full rounded-lg border p-4 text-left ${
                  selectedFood?.foodId === food.foodId
                    ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10"
                    : "border-gray-200 dark:border-gray-700"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-gray-800 dark:text-white">
                    {food.name}
                  </span>
                  <span className="text-sm text-blue-600">
                    {formatNumber(food.calories)} kcal /{" "}
                    {food.servingSize} {food.servingUnit}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Protein: {formatNumber(food.protein)}g ·
                  Carbs: {formatNumber(food.carbs)}g ·
                  Fat: {formatNumber(food.fat)}g
                </p>
              </button>
            ))}
          </div>
        )}

        {selectedFood && (
          <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-500/10">
            <p className="font-semibold text-gray-800 dark:text-white">
              Món đã chọn: {selectedFood.name}
            </p>

            <p className="mt-1 text-sm text-gray-500">
              Khẩu phần chuẩn: {selectedFood.servingSize}{" "}
              {selectedFood.servingUnit}
            </p>

            <label className="mt-4 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Số lượng ({selectedFood.servingUnit})
            </label>

            <input
              type="number"
              min="0.01"
              step="any"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white sm:max-w-xs"
            />

            <button
              type="button"
              onClick={addFood}
              disabled={saving || !selectedMealId}
              className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Đang lưu..." : "Thêm món vào bữa ăn"}
            </button>

            {!selectedMealId && (
              <p className="mt-2 text-xs text-red-600">
                Hãy tạo hoặc chọn bữa ăn trước khi thêm món.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Chi tiết bữa ăn */}
      {selectedMeal && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
          <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white">
            4. Chi tiết {getMealLabel(selectedMeal.mealType)}
          </h3>

          {selectedMeal.items.length === 0 ? (
            <p className="text-sm text-gray-500">
              Bữa ăn này chưa có món nào.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 dark:border-gray-700">
                    <th className="px-3 py-3">Món ăn</th>
                    <th className="px-3 py-3">Số lượng</th>
                    <th className="px-3 py-3">Calo</th>
                    <th className="px-3 py-3">Protein</th>
                    <th className="px-3 py-3">Carbs</th>
                    <th className="px-3 py-3">Fat</th>
                    <th className="px-3 py-3">Thao tác</th>
                  </tr>
                </thead>

                <tbody>
                  {selectedMeal.items.map((item) => (
                    <tr
                      key={item.itemId}
                      className="border-b border-gray-100 dark:border-gray-800"
                    >
                      <td className="px-3 py-3 font-medium text-gray-800 dark:text-white">
                        {item.foodName}
                      </td>
                      <td className="px-3 py-3">
                        {formatNumber(item.quantity)} {item.unit}
                      </td>
                      <td className="px-3 py-3">
                        {formatNumber(item.calories)}
                      </td>
                      <td className="px-3 py-3">
                        {formatNumber(item.protein)}g
                      </td>
                      <td className="px-3 py-3">
                        {formatNumber(item.carbs)}g
                      </td>
                      <td className="px-3 py-3">
                        {formatNumber(item.fat)}g
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => removeFood(item.itemId)}
                          disabled={saving}
                          className="text-red-600 hover:text-red-800 disabled:opacity-50"
                        >
                          Xóa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-5 grid gap-3 rounded-lg bg-gray-50 p-4 dark:bg-gray-800/50 sm:grid-cols-4">
            <div>
              <p className="text-xs text-gray-500">Tổng năng lượng</p>
              <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                {formatNumber(selectedMeal.totalCalories)} kcal
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Protein</p>
              <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                {formatNumber(selectedMeal.totalProtein)}g
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Carbs</p>
              <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                {formatNumber(selectedMeal.totalCarbs)}g
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Fat</p>
              <p className="mt-1 font-semibold text-gray-800 dark:text-white">
                {formatNumber(selectedMeal.totalFat)}g
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
