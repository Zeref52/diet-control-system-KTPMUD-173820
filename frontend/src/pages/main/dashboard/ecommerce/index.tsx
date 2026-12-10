
import { useEffect, useState } from "react";
import { PageMeta } from "@/components/shared/page-meta";
import { apiRequest } from "@/services/api";

type Meal = {
  mealId: string;
  mealType: "breakfast" | "lunch" | "dinner" | "snack";
  date: string;
  totalCalories: number;
  totalCarbs: number;
  totalProtein: number;
  totalFat: number;
  createdAt?: string;
};

type GoalTargets = {
  targetCalories?: number;
  targetCarbs?: number;
  targetProtein?: number;
  targetFat?: number;
};

type GoalsResponse = GoalTargets & {
  goals?: GoalTargets;
};

type MealsResponse = {
  total: number;
  meals: Meal[];
};

function todayString() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatNumber(value: number) {
  return Number(value.toFixed(1)).toLocaleString("vi-VN");
}

function getMealInfo(type: Meal["mealType"]) {
  const mealInfo = {
    breakfast: {
      name: "Bữa sáng",
      icon: "🌅",
    },
    lunch: {
      name: "Bữa trưa",
      icon: "🍱",
    },
    dinner: {
      name: "Bữa tối",
      icon: "🌙",
    },
    snack: {
      name: "Bữa phụ",
      icon: "🍎",
    },
  };

  return mealInfo[type];
}

export default function EcommercePage() {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [goals, setGoals] = useState<GoalTargets>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadDashboard() {
      try {
        setLoading(true);
        setError("");

        const [mealData, goalData] = await Promise.all([
          apiRequest<MealsResponse>("/meals"),
          apiRequest<GoalsResponse>("/goals"),
        ]);

        setMeals(Array.isArray(mealData.meals) ? mealData.meals : []);

        // Hỗ trợ cả dạng { goals: {...} } và dạng {...}
        setGoals(goalData.goals ?? goalData);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải dữ liệu Dashboard.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, []);

  const today = todayString();

  const todayMeals = meals
    .filter((meal) => {
      const mealDate =
        typeof meal.date === "string"
          ? meal.date.slice(0, 10)
          : "";

      return mealDate === today;
    })
    .sort((a, b) => {
      return (
        new Date(b.createdAt ?? b.date).getTime() -
        new Date(a.createdAt ?? a.date).getTime()
      );
    });

  const consumedCalories = todayMeals.reduce(
    (total, meal) => total + Number(meal.totalCalories || 0),
    0,
  );

  const consumedCarbs = todayMeals.reduce(
    (total, meal) => total + Number(meal.totalCarbs || 0),
    0,
  );

  const consumedProtein = todayMeals.reduce(
    (total, meal) => total + Number(meal.totalProtein || 0),
    0,
  );

  const consumedFat = todayMeals.reduce(
    (total, meal) => total + Number(meal.totalFat || 0),
    0,
  );

  const targetCalories = Number(goals.targetCalories || 0);
  const targetCarbs = Number(goals.targetCarbs || 0);
  const targetProtein = Number(goals.targetProtein || 0);
  const targetFat = Number(goals.targetFat || 0);

  const remainingCalories =
    targetCalories > 0
      ? Math.max(0, targetCalories - consumedCalories)
      : null;

  const caloriePercent =
    targetCalories > 0
      ? Math.round((consumedCalories / targetCalories) * 100)
      : 0;

  const nutrition = [
    {
      name: "Protein",
      current: consumedProtein,
      target: targetProtein,
      color: "bg-blue-500",
    },
    {
      name: "Carbs",
      current: consumedCarbs,
      target: targetCarbs,
      color: "bg-amber-500",
    },
    {
      name: "Fat",
      current: consumedFat,
      target: targetFat,
      color: "bg-purple-500",
    },
  ];

  return (
    <>
      <PageMeta
        title="Dashboard | Diet Control"
        description="Theo dõi chế độ ăn và dinh dưỡng hằng ngày"
      />

      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Tổng quan dinh dưỡng
          </h1>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Theo dõi chế độ ăn và tình trạng dinh dưỡng hôm nay.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 p-4 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500 dark:border-gray-800 dark:bg-white/[0.03]">
            Đang tải dữ liệu dinh dưỡng...
          </div>
        ) : (
          <>
            {/* Tổng quan calo */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
                <p className="text-sm text-gray-500">Calo đã nạp</p>

                <h2 className="mt-3 text-2xl font-bold text-gray-900 dark:text-white">
                  {formatNumber(consumedCalories)}
                  <span className="text-sm font-normal"> kcal</span>
                </h2>

                <p className="mt-2 text-xs text-blue-500">
                  {targetCalories > 0
                    ? `${caloriePercent}% mục tiêu`
                    : "Chưa thiết lập mục tiêu"}
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
                <p className="text-sm text-gray-500">Mục tiêu calo</p>

                <h2 className="mt-3 text-2xl font-bold text-gray-900 dark:text-white">
                  {targetCalories > 0
                    ? formatNumber(targetCalories)
                    : "--"}
                  <span className="text-sm font-normal"> kcal</span>
                </h2>

                <p className="mt-2 text-xs text-gray-500">
                  Mục tiêu từ hồ sơ F2
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
                <p className="text-sm text-gray-500">Calo còn lại</p>

                <h2 className="mt-3 text-2xl font-bold text-green-600">
                  {remainingCalories !== null
                    ? formatNumber(remainingCalories)
                    : "--"}
                  <span className="text-sm font-normal"> kcal</span>
                </h2>

                <p className="mt-2 text-xs text-gray-500">
                  Theo mục tiêu đã thiết lập
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
                <p className="text-sm text-gray-500">Số bữa ăn</p>

                <h2 className="mt-3 text-2xl font-bold text-gray-900 dark:text-white">
                  {todayMeals.length}
                  <span className="text-sm font-normal"> bữa</span>
                </h2>

                <p className="mt-2 text-xs text-gray-500">
                  Đã ghi nhận hôm nay
                </p>
              </div>
            </div>

            {/* Tiến độ calo và thành phần dinh dưỡng */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Năng lượng hôm nay
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  Tiến độ so với mục tiêu dinh dưỡng
                </p>

                <div className="mt-8 flex items-center justify-center">
                  <div
                    className="relative flex size-52 items-center justify-center rounded-full"
                    style={{
                      background: targetCalories > 0
                        ? `conic-gradient(#3b82f6 ${Math.min(caloriePercent, 100)}%, #e5e7eb 0)`
                        : "#e5e7eb",
                    }}
                  >
                    <div className="flex size-40 flex-col items-center justify-center rounded-full bg-white dark:bg-gray-900">
                      <p className="text-3xl font-bold text-gray-900 dark:text-white">
                        {targetCalories > 0 ? `${caloriePercent}%` : "--"}
                      </p>

                      <p className="mt-1 text-sm text-gray-500">
                        Đã nạp
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-8 flex justify-between border-t border-gray-100 pt-5 dark:border-gray-800">
                  <div>
                    <p className="text-xs text-gray-500">Đã nạp</p>

                    <p className="mt-1 font-semibold text-gray-900 dark:text-white">
                      {formatNumber(consumedCalories)} kcal
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-gray-500">Mục tiêu</p>

                    <p className="mt-1 font-semibold text-gray-900 dark:text-white">
                      {targetCalories > 0
                        ? `${formatNumber(targetCalories)} kcal`
                        : "Chưa thiết lập"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Macronutrients */}
              <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Thành phần dinh dưỡng
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  Tổng lượng dinh dưỡng từ các bữa ăn hôm nay
                </p>

                <div className="mt-8 space-y-8">
                  {nutrition.map((item) => {
                    const percent =
                      item.target > 0
                        ? Math.min(
                            Math.round(
                              (item.current / item.target) * 100,
                            ),
                            100,
                          )
                        : 0;

                    return (
                      <div key={item.name}>
                        <div className="mb-2 flex justify-between gap-2">
                          <span className="font-medium text-gray-800 dark:text-white">
                            {item.name}
                          </span>

                          <span className="text-sm text-gray-500">
                            {formatNumber(item.current)}g /{" "}
                            {item.target > 0
                              ? `${formatNumber(item.target)}g`
                              : "--"}
                          </span>
                        </div>

                        <div className="h-3 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                          <div
                            className={`h-full rounded-full ${item.color}`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>

                        {item.target <= 0 && (
                          <p className="mt-1 text-xs text-gray-400">
                            Chưa thiết lập chỉ tiêu
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Nhật ký bữa ăn */}
            <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Nhật ký bữa ăn
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  Các bữa ăn được ghi nhận trong ngày hôm nay
                </p>
              </div>

              {todayMeals.length === 0 ? (
                <div className="rounded-xl bg-gray-50 p-8 text-center dark:bg-white/[0.05]">
                  <div className="text-4xl">🍽️</div>

                  <p className="mt-3 font-medium text-gray-800 dark:text-white">
                    Chưa có bữa ăn hôm nay
                  </p>

                  <p className="mt-1 text-sm text-gray-500">
                    Hãy ghi lại bữa ăn để theo dõi dinh dưỡng.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {todayMeals.map((meal) => {
                    const info = getMealInfo(meal.mealType);

                    return (
                      <div
                        key={meal.mealId}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-100 p-4 dark:border-gray-800"
                      >
                        <div className="flex items-center gap-4">
                          <div className="flex size-12 items-center justify-center rounded-xl bg-gray-100 text-2xl dark:bg-gray-800">
                            {info.icon}
                          </div>

                          <div>
                            <p className="font-semibold text-gray-900 dark:text-white">
                              {info.name}
                            </p>

                            <p className="mt-1 text-sm text-gray-500">
                              {new Date(
                                meal.date.slice(0, 10) + "T00:00:00",
                              ).toLocaleDateString("vi-VN")}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="font-semibold text-gray-900 dark:text-white">
                            {formatNumber(Number(meal.totalCalories || 0))} kcal
                          </p>

                          <p className="mt-1 text-xs text-gray-500">
                            P: {formatNumber(Number(meal.totalProtein || 0))}g
                            {" · "}
                            C: {formatNumber(Number(meal.totalCarbs || 0))}g
                            {" · "}
                            F: {formatNumber(Number(meal.totalFat || 0))}g
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
