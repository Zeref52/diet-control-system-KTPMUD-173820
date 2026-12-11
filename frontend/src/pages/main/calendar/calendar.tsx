
import { useEffect, useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import classicThemePlugin from "@fullcalendar/react/themes/classic";

import { apiRequest } from "@/services/api";

type Meal = {
  mealId: string;
  mealType: string;
  date: string;
  totalCalories: number | string;
  totalCarbs: number | string;
  totalProtein: number | string;
  totalFat: number | string;
};

type MealItem = {
  itemId: string;
  foodId: string;
  foodName: string;
  quantity: number | string;
  unit: string;
  calories: number | string;
  carbs: number | string;
  protein: number | string;
  fat: number | string;
};

type MealDetail = Meal & {
  items: MealItem[];
};

const mealTypeLabels: Record<string, string> = {
  breakfast: "Bữa sáng",
  lunch: "Bữa trưa",
  dinner: "Bữa tối",
  snack: "Bữa phụ",
};

const formatNumber = (value: number | string | null | undefined) =>
  Number(value || 0).toLocaleString("vi-VN", {
    maximumFractionDigits: 1,
  });

const getDateKey = (date: string) => date.slice(0, 10);

const formatDate = (date: string) => {
  const [year, month, day] = getDateKey(date).split("-");
  return `${day}/${month}/${year}`;
};

export default function Calendar() {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedMeal, setSelectedMeal] = useState<MealDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadMeals = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await apiRequest<{ meals: Meal[] }>("/meals");
        const mealList = response.meals || [];

        setMeals(mealList);

        if (mealList.length > 0) {
          setSelectedDate(getDateKey(mealList[0].date));
        } else {
          setSelectedDate(new Date().toLocaleDateString("en-CA"));
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải lịch sử ăn uống.",
        );
      } finally {
        setLoading(false);
      }
    };

    loadMeals();
  }, []);

  const calendarEvents = useMemo(
    () =>
      meals.map((meal) => ({
        id: meal.mealId,
        title: `${mealTypeLabels[meal.mealType] || "Bữa ăn"} · ${formatNumber(meal.totalCalories)} kcal`,
        start: getDateKey(meal.date),
        allDay: true,
        backgroundColor: "#16a34a",
        borderColor: "#16a34a",
        extendedProps: {
          mealId: meal.mealId,
        },
      })),
    [meals],
  );

  const selectedMeals = meals.filter(
    (meal) =>
      selectedDate && getDateKey(meal.date) === selectedDate,
  );

  const dailyTotals = selectedMeals.reduce(
    (total, meal) => ({
      calories: total.calories + Number(meal.totalCalories || 0),
      carbs: total.carbs + Number(meal.totalCarbs || 0),
      protein: total.protein + Number(meal.totalProtein || 0),
      fat: total.fat + Number(meal.totalFat || 0),
    }),
    { calories: 0, carbs: 0, protein: 0, fat: 0 },
  );

  const handleDateClick = (date: string) => {
    setSelectedDate(date);
    setSelectedMeal(null);
    setError("");
  };

  const handleEventClick = async (mealId: string) => {
    try {
      setDetailLoading(true);
      setSelectedMeal(null);
      setError("");

      const response = await apiRequest<{ meal: MealDetail }>(
        `/meals/${mealId}`,
      );

      setSelectedMeal(response.meal);
      setSelectedDate(getDateKey(response.meal.date));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải chi tiết bữa ăn.",
      );
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="mb-5">
          <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
            Lịch sử ăn uống
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Theo dõi các bữa ăn đã ghi nhận theo từng ngày.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-10 text-center text-gray-500">
            Đang tải lịch sử ăn uống...
          </p>
        ) : (
          <FullCalendar
            plugins={[
              classicThemePlugin,
              dayGridPlugin,
              interactionPlugin,
            ]}
            initialView="dayGridMonth"
            locale={{
              code: "vi",
              todayText: "Hôm nay",
              monthText: "Tháng",
              weekTextLong: "Tuần",
              dayText: "Ngày",
            }}
            firstDay={1}
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "",
            }}
            events={calendarEvents}
            dateClick={(info) => handleDateClick(info.dateStr)}
            eventClick={(info) =>
              handleEventClick(String(info.event.extendedProps.mealId))
            }
            dayMaxEvents={true}
            height="auto"
            eventDisplay="block"
          />
        )}
      </div>

      {!loading && (
        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
          <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white">
            {selectedDate
              ? `Bữa ăn ngày ${formatDate(selectedDate)}`
              : "Chi tiết bữa ăn"}
          </h3>

          {selectedMeals.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Chưa có bữa ăn nào được ghi nhận trong ngày này.
            </p>
          ) : (
            <>
              <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  {
                    label: "Calories",
                    value: dailyTotals.calories,
                    unit: "kcal",
                  },
                  {
                    label: "Carbs",
                    value: dailyTotals.carbs,
                    unit: "g",
                  },
                  {
                    label: "Protein",
                    value: dailyTotals.protein,
                    unit: "g",
                  },
                  {
                    label: "Fat",
                    value: dailyTotals.fat,
                    unit: "g",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800"
                  >
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {item.label}
                    </p>
                    <p className="mt-1 text-xl font-semibold text-gray-800 dark:text-white">
                      {formatNumber(item.value)}{" "}
                      <span className="text-sm font-normal">
                        {item.unit}
                      </span>
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                {selectedMeals.map((meal) => (
                  <button
                    key={meal.mealId}
                    type="button"
                    onClick={() => handleEventClick(meal.mealId)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 p-4 text-left transition hover:border-green-500 dark:border-gray-700"
                  >
                    <div>
                      <p className="font-medium text-gray-800 dark:text-white">
                        {mealTypeLabels[meal.mealType] || "Bữa ăn"}
                      </p>
                      <p className="mt-1 text-sm text-gray-500">
                        Nhấn để xem danh sách món ăn
                      </p>
                    </div>

                    <p className="font-semibold text-green-600">
                      {formatNumber(meal.totalCalories)} kcal
                    </p>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {detailLoading && (
        <p className="text-center text-sm text-gray-500">
          Đang tải chi tiết bữa ăn...
        </p>
      )}

      {selectedMeal && (
        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                Chi tiết{" "}
                {mealTypeLabels[selectedMeal.mealType] || "bữa ăn"}
              </h3>
              <p className="text-sm text-gray-500">
                Ngày {formatDate(selectedMeal.date)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedMeal(null)}
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300"
            >
              Đóng
            </button>
          </div>

          {selectedMeal.items.length === 0 ? (
            <p className="text-sm text-gray-500">
              Bữa ăn này chưa có món ăn nào.
            </p>
          ) : (
            <div className="space-y-3">
              {selectedMeal.items.map((item) => (
                <div
                  key={item.itemId}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3 last:border-0 dark:border-gray-800"
                >
                  <div>
                    <p className="font-medium text-gray-800 dark:text-white">
                      {item.foodName}
                    </p>
                    <p className="text-sm text-gray-500">
                      {formatNumber(item.quantity)} {item.unit}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-medium text-gray-800 dark:text-white">
                      {formatNumber(item.calories)} kcal
                    </p>
                    <p className="text-xs text-gray-500">
                      C {formatNumber(item.carbs)}g · P{" "}
                      {formatNumber(item.protein)}g · F{" "}
                      {formatNumber(item.fat)}g
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
