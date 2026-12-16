import { apiRequest } from "@/services/api";

// ------------------------------------------------------------------
// Kiểu dữ liệu dùng chung
// ------------------------------------------------------------------
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type Portion = {
  portionId: string;
  unitName: string;
  grams: number;
  isDefault: boolean;
};

export type FoodComponent = {
  foodId: string;
  name: string;
  grams: number;
  unitName: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
};

export type ComponentInput = { foodId: string; grams: number; label?: string };

export type Food = {
  foodId: string;
  name: string;
  category?: string;
  servingSize: number;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
  portions: Portion[];
  components?: FoodComponent[];
  isMine?: boolean;
  lastPortion?: string;
  times?: number;
};

export type DiaryItem = {
  itemId: string;
  foodId: string;
  name: string;
  grams: number;
  portionLabel: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
};

export type ScheduleSlot = {
  key: string;
  label: string;
  time: string;
  share: number;
  mealType: MealType;
  targetCalories?: number | null;
};

export type DiaryMeal = ScheduleSlot & {
  items: DiaryItem[];
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
};

export type DiaryDay = {
  date: string;
  currentSlot: string;
  goals: { calories: number; carbs: number; protein: number; fat: number } | null;
  totals: { calories: number; carbs: number; protein: number; fat: number };
  remaining: number | null;
  meals: DiaryMeal[];
};

export type GoalType = "lose" | "maintain" | "gain";
export type Chronotype = "early" | "office" | "night_owl" | "night_shift";
export type Gender = "male" | "female" | "other";
export type Activity = "sedentary" | "light" | "moderate" | "active" | "very_active";

export type Plan = {
  bmi: number;
  bmiCategory: string;
  bmiLabel: string;
  bmiAdvice: string;
  healthyWeight: { min: number; max: number };
  bmr: number;
  tdee: number;
  activityLabel: string;
  suggestion: { goalType: GoalType; targetWeight: number; weeklyRate: number };
  goalType: GoalType;
  targetWeight: number;
  weeklyRate: number;
  dailyCalories: number;
  dailyDelta: number;
  macros: { protein: number; carbs: number; fat: number; fiber: number; sugar: number; sodium: number };
  chronotype: Chronotype;
  chronotypeLabel: string;
  schedule: ScheduleSlot[];
  weeksToGoal: number;
  goalDate: string | null;
  roadmap: { week: number; date: string; weight: number; bmi: number }[];
  warnings: string[];
};

export type HealthProfile = {
  age: number | null;
  gender: Gender | null;
  height: number | null;
  weight: number | null;
  activity_level: Activity | null;
  medical_conditions: string[] | null;
  allergies: string[] | null;
  goal_type: GoalType | null;
  target_weight: number | null;
  weekly_rate: number | null;
  chronotype: Chronotype | null;
  meal_schedule: ScheduleSlot[] | null;
};

export type ChronotypeOption = {
  key: Chronotype;
  label: string;
  description: string;
  wake: string;
  sleep: string;
  slots: ScheduleSlot[];
};

export type HealthResponse = {
  configured: boolean;
  missing?: string[];
  profile: HealthProfile | null;
  plan?: Plan;
  weights?: { date: string; weight: number }[];
  options: {
    chronotypes: ChronotypeOption[];
    activities: { key: Activity; label: string; factor: number }[];
    weeklyRates: Record<GoalType, number[]>;
  };
};

// ------------------------------------------------------------------
// Tiện ích ngày giờ (theo giờ máy người dùng)
// ------------------------------------------------------------------
export function toDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toDateString(d);
}

export function formatDateVi(date: string) {
  const today = toDateString();
  if (date === today) return "Hôm nay";
  if (date === shiftDate(today, -1)) return "Hôm qua";
  if (date === shiftDate(today, 1)) return "Ngày mai";
  const d = new Date(`${date}T00:00:00`);
  const weekday = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][d.getDay()];
  return `${weekday}, ${d.getDate()}/${d.getMonth() + 1}`;
}

export function fmt(value: number | null | undefined, digits = 0) {
  if (value == null || !Number.isFinite(Number(value))) return "--";
  return Number(value).toLocaleString("vi-VN", { maximumFractionDigits: digits });
}

export function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

// ------------------------------------------------------------------
// Gọi API
// ------------------------------------------------------------------
export const dietApi = {
  getDay: (date: string) =>
    apiRequest<DiaryDay>(`/diary?date=${date}&time=${nowTime()}`),

  addItem: (body: {
    date: string;
    slot: string;
    foodId: string;
    portionId?: string;
    servings?: number;
    grams?: number;
    components?: ComponentInput[];
  }) =>
    apiRequest<{ message: string; day: DiaryDay }>("/diary/items", {
      method: "POST",
      body: JSON.stringify({ ...body, time: nowTime() }),
    }),

  removeItem: (itemId: string) =>
    apiRequest<{ day: DiaryDay }>(`/diary/items/${itemId}?time=${nowTime()}`, {
      method: "DELETE",
    }),

  copyDay: (fromDate: string, toDate: string, slot?: string) =>
    apiRequest<{ message: string; day: DiaryDay }>("/diary/copy", {
      method: "POST",
      body: JSON.stringify({ fromDate, toDate, slot, time: nowTime() }),
    }),

  recent: (slot: string) =>
    apiRequest<{ results: Food[]; suggested: Food[] }>(
      `/diary/recent?slot=${encodeURIComponent(slot)}&limit=12`,
    ),

  createFood: (body: {
    name: string;
    category?: string;
    portionName?: string;
    servingSize?: number;
    calories?: number;
    carbs?: number;
    protein?: number;
    fat?: number;
    components?: ComponentInput[];
  }) =>
    apiRequest<{ message: string; food: Food }>("/foods", { method: "POST", body: JSON.stringify(body) }),

  deleteFood: (foodId: string) =>
    apiRequest<{ message: string }>(`/foods/${foodId}`, { method: "DELETE" }),

  search: (q: string) =>
    apiRequest<{ results: Food[] }>(
      `/foods/search?q=${encodeURIComponent(q)}&limit=20`,
    ),

  health: () => apiRequest<HealthResponse>("/health"),

  preview: (body: Record<string, unknown>) =>
    apiRequest<{ plan: Plan }>("/health/preview", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  savePlan: (body: Record<string, unknown>) =>
    apiRequest<{ message: string; plan: Plan; weights: { date: string; weight: number }[] }>(
      "/health/plan",
      { method: "PUT", body: JSON.stringify({ ...body, today: toDateString() }) },
    ),

  logWeight: (weight: number) =>
    apiRequest<{ weights: { date: string; weight: number }[] }>("/health/weight", {
      method: "POST",
      body: JSON.stringify({ weight, date: toDateString() }),
    }),
};

export const MEAL_ICONS: Record<MealType, string> = {
  breakfast: "☀",
  lunch: "◐",
  dinner: "☾",
  snack: "•",
};

export const BMI_COLORS: Record<string, string> = {
  underweight: "text-sky-600 bg-sky-50 dark:bg-sky-500/10 dark:text-sky-300",
  normal: "text-green-700 bg-green-50 dark:bg-green-500/10 dark:text-green-300",
  overweight: "text-amber-700 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-300",
  obese_1: "text-orange-700 bg-orange-50 dark:bg-orange-500/10 dark:text-orange-300",
  obese_2: "text-red-700 bg-red-50 dark:bg-red-500/10 dark:text-red-300",
};

export const GOAL_LABELS: Record<GoalType, string> = {
  lose: "Giảm cân",
  maintain: "Giữ cân",
  gain: "Tăng cân",
};
