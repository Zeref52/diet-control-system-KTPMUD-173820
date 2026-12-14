import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { InstallAppCard } from "@/components/shared/install-app";
import { PageMeta } from "@/components/shared/page-meta";
import {
  BMI_COLORS,
  GOAL_LABELS,
  dietApi,
  errorText,
  fmt,
  toDateString,
  type DiaryDay,
  type HealthResponse,
} from "@/services/diet";

function Ring({ value, max }: { value: number; max: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  const over = max > 0 && value > max;
  return (
    <svg viewBox="0 0 120 120" className="size-36 shrink-0" role="img" aria-label="Tiến độ calo hôm nay">
      <circle cx="60" cy="60" r={r} strokeWidth="12" fill="none" className="stroke-gray-100 dark:stroke-gray-800" />
      <circle
        cx="60"
        cy="60"
        r={r}
        strokeWidth="12"
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`}
        transform="rotate(-90 60 60)"
        className={over ? "stroke-red-500" : "stroke-green-500"}
      />
      <text x="60" y="58" textAnchor="middle" className="fill-gray-900 text-[22px] font-bold dark:fill-white">
        {fmt(value)}
      </text>
      <text x="60" y="78" textAnchor="middle" className="fill-gray-500 text-[11px]">
        / {fmt(max)} kcal
      </text>
    </svg>
  );
}

export default function HomePage() {
  const [day, setDay] = useState<DiaryDay | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([dietApi.getDay(toDateString()), dietApi.health()])
      .then(([d, h]) => {
        setDay(d);
        setHealth(h);
      })
      .catch((err) => setError(errorText(err, "Không tải được dữ liệu")))
      .finally(() => setLoading(false));
  }, []);

  const plan = health?.plan;
  const current = day?.meals.find((m) => m.key === day.currentSlot);
  const hour = new Date().getHours();
  const greeting = hour < 11 ? "Chào buổi sáng" : hour < 14 ? "Chào buổi trưa" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";

  // Người dùng mới (chưa có kế hoạch): đưa vào phần thiết lập từng bước trước
  let skippedStart = false;
  try {
    skippedStart = sessionStorage.getItem("skip-start") === "1";
  } catch {
    /* bỏ qua */
  }
  if (!loading && health && !health.configured && !skippedStart) {
    return <Navigate to="/start" replace />;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageMeta title="Tổng quan hôm nay | DietCare" description="Tình hình ăn uống hôm nay" />

      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{greeting}</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Tổng quan ăn uống hôm nay của bạn.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && <p className="text-gray-500">Đang tải...</p>}

      {!loading && health && !health.configured && (
        <section className="rounded-2xl border border-green-200 bg-green-50 p-6 dark:border-green-500/30 dark:bg-green-500/10">
          <h2 className="text-xl font-semibold text-green-800 dark:text-green-300">Bắt đầu trong 1 phút</h2>
          <p className="mt-1 text-sm text-green-800 dark:text-green-300">
            Nhập tuổi, giới tính, chiều cao, cân nặng. Hệ thống tính BMI, gợi ý mục tiêu, calo mỗi ngày và lịch ăn theo nhịp sinh hoạt của bạn.
          </p>
          <Link to="/start" className="mt-4 inline-block rounded-lg bg-green-600 px-5 py-2.5 font-semibold text-white hover:bg-green-700">
            Thiết lập kế hoạch từng bước
          </Link>
        </section>
      )}

      {!loading && day && (
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="flex items-center gap-5 rounded-2xl border border-gray-200 bg-white p-5 lg:col-span-2 dark:border-gray-800 dark:bg-white/[0.03]">
            <Ring value={day.totals.calories} max={day.goals?.calories || 0} />
            <div className="min-w-0 flex-1 space-y-3">
              <p className={`text-lg font-semibold ${day.remaining != null && day.remaining < 0 ? "text-red-600" : "text-gray-900 dark:text-white"}`}>
                {day.remaining == null
                  ? "Chưa có chỉ tiêu calo"
                  : day.remaining >= 0
                    ? `Còn ${fmt(day.remaining)} kcal hôm nay`
                    : `Đã vượt ${fmt(-day.remaining)} kcal`}
              </p>
              {current && (
                <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/50">
                  <p className="text-xs text-gray-500 dark:text-gray-400">Bữa hiện tại · {current.time}</p>
                  <p className="font-semibold text-gray-800 dark:text-white">
                    {current.label}: {fmt(current.calories)}
                    {current.targetCalories ? ` / ${fmt(current.targetCalories)}` : ""} kcal
                  </p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Link to="/diary" className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700">
                  Ghi món {current ? current.label.toLowerCase() : ""}
                </Link>
                <Link
                  to={`/meal-recommendations${current ? `?mealType=${current.mealType}` : ""}`}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                >
                  Hôm nay ăn gì?
                </Link>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
            <p className="text-sm text-gray-500 dark:text-gray-400">Chỉ số BMI</p>
            {plan ? (
              <>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-3xl font-bold text-gray-900 dark:text-white">{fmt(plan.bmi, 1)}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${BMI_COLORS[plan.bmiCategory] || ""}`}>{plan.bmiLabel}</span>
                </div>
                <p className="mt-3 text-sm text-gray-700 dark:text-gray-300">
                  {GOAL_LABELS[plan.goalType]}
                  {plan.goalType !== "maintain" && ` đến ${fmt(plan.targetWeight, 1)} kg, khoảng ${plan.weeksToGoal} tuần`}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{plan.chronotypeLabel}</p>
                <Link to="/plan" className="mt-3 inline-block text-sm text-green-700 underline">
                  Xem lộ trình
                </Link>
              </>
            ) : (
              <Link to="/plan" className="mt-2 inline-block text-sm text-green-700 underline">
                Nhập thông tin để tính BMI
              </Link>
            )}
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-5 lg:col-span-3 dark:border-gray-800 dark:bg-white/[0.03]">
            <h2 className="mb-3 text-lg font-semibold text-gray-800 dark:text-white">Các bữa hôm nay</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {day.meals.map((m) => (
                <Link
                  key={m.key}
                  to="/diary"
                  className={`rounded-xl border p-3 hover:border-green-600 ${m.key === day.currentSlot ? "border-green-600" : "border-gray-200 dark:border-gray-700"}`}
                >
                  <p className="text-xs text-gray-500 dark:text-gray-400">{m.time}</p>
                  <p className="font-semibold text-gray-800 dark:text-white">{m.label}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    {m.items.length ? m.items.map((i) => i.name).join(", ") : "Chưa ghi"}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {fmt(m.calories)}
                    {m.targetCalories ? ` / ${fmt(m.targetCalories)}` : ""} kcal
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}

      {!loading && <InstallAppCard />}
    </div>
  );
}
