import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { PageMeta } from "@/components/shared/page-meta";
import {
  BMI_COLORS,
  GOAL_LABELS,
  dietApi,
  errorText,
  fmt,
  type Activity,
  type Chronotype,
  type Gender,
  type GoalType,
  type HealthResponse,
  type Plan,
} from "@/services/diet";

/**
 * Thiết lập kế hoạch theo từng bước (giống luồng của app Wao):
 * 1. Chỉ số cơ thể -> BMI   2. Mục tiêu   3. Vận động   4. Nhịp sinh hoạt   5. Calo mục tiêu
 */

const STEPS = ["Chỉ số cơ thể", "Mục tiêu", "Vận động", "Nhịp sinh hoạt", "Calo mục tiêu"];
const CONDITIONS = ["Tiểu đường", "Tăng huyết áp", "Mỡ máu cao", "Gout", "Dạ dày"];
const RATE_LABELS: Record<string, string> = {
  "0.25": "Nhẹ nhàng",
  "0.5": "Khuyên dùng",
  "0.75": "Nhanh",
  "1": "Rất nhanh",
};
const ACTIVITY_HINTS: Record<Activity, string> = {
  sedentary: "Ngồi nhiều, gần như không tập",
  light: "Đi lại nhẹ, tập 1 đến 3 buổi/tuần",
  moderate: "Tập 3 đến 5 buổi/tuần",
  active: "Tập nặng 6 đến 7 buổi/tuần",
  very_active: "Lao động chân tay hoặc tập 2 lần/ngày",
};

const inputClass =
  "w-full rounded-xl border border-gray-300 px-4 py-3 text-lg text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-600/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white";

function choiceClass(on: boolean) {
  return `rounded-xl border p-4 text-left transition ${
    on
      ? "border-green-600 bg-green-50 ring-2 ring-green-600/20 dark:bg-green-500/10"
      : "border-gray-200 hover:border-gray-400 dark:border-gray-700"
  }`;
}

// BMI tính ngay trên máy để hiện kết quả tức thì (chuẩn châu Á)
function quickBmi(height: number, weight: number) {
  if (!height || !weight) return null;
  const bmi = weight / (height / 100) ** 2;
  if (!Number.isFinite(bmi) || bmi < 10 || bmi > 80) return null;
  const level =
    bmi < 18.5
      ? { key: "underweight", label: "Thiếu cân" }
      : bmi < 23
        ? { key: "normal", label: "Bình thường" }
        : bmi < 25
          ? { key: "overweight", label: "Thừa cân" }
          : bmi < 30
            ? { key: "obese_1", label: "Béo phì độ I" }
            : { key: "obese_2", label: "Béo phì độ II" };
  return { bmi, ...level };
}

export default function StartPage() {
  const navigate = useNavigate();
  const [options, setOptions] = useState<HealthResponse["options"] | null>(null);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [age, setAge] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [goalType, setGoalType] = useState<GoalType | "">("");
  const [targetWeight, setTargetWeight] = useState("");
  const [weeklyRate, setWeeklyRate] = useState<number | null>(null);
  const [activity, setActivity] = useState<Activity>("light");
  const [conditions, setConditions] = useState<string[]>([]);
  const [chronotype, setChronotype] = useState<Chronotype>("office");

  // Điền sẵn thông tin đã có (khi thiết lập lại)
  useEffect(() => {
    dietApi
      .health()
      .then((res) => {
        setOptions(res.options);
        const p = res.profile;
        if (p?.age != null) setAge(String(p.age));
        if (p?.gender) setGender(p.gender);
        if (p?.height != null) setHeight(String(p.height));
        if (p?.weight != null) setWeight(String(p.weight));
        if (p?.activity_level) setActivity(p.activity_level);
        if (p?.medical_conditions) setConditions(p.medical_conditions);
        if (p?.chronotype) setChronotype(p.chronotype);
        if (res.configured && res.plan) {
          setGoalType(res.plan.goalType);
          setTargetWeight(String(res.plan.targetWeight));
          setWeeklyRate(res.plan.weeklyRate);
        }
      })
      .catch((err) => setError(errorText(err, "Không tải được dữ liệu")))
      .finally(() => setLoading(false));
  }, []);

  const bodyReady = Boolean(Number(age) >= 10 && gender && Number(height) >= 100 && Number(weight) >= 25);
  const bmi = quickBmi(Number(height), Number(weight));

  const body = useMemo(() => {
    const b: Record<string, unknown> = {
      age: Number(age),
      gender,
      height: Number(height),
      weight: Number(weight),
      activityLevel: activity,
      medicalConditions: conditions,
      chronotype,
      schedule: null,
    };
    if (goalType) b.goalType = goalType;
    if (goalType && goalType !== "maintain" && targetWeight !== "") b.targetWeight = Number(targetWeight);
    if (weeklyRate != null) b.weeklyRate = weeklyRate;
    return b;
  }, [age, gender, height, weight, activity, conditions, chronotype, goalType, targetWeight, weeklyRate]);

  // Tính thử kế hoạch mỗi khi thông tin thay đổi
  useEffect(() => {
    if (!bodyReady) return;
    const timer = window.setTimeout(() => {
      dietApi
        .preview(body)
        .then((res) => {
          setPlan(res.plan);
          setError("");
        })
        .catch((err) => setError(errorText(err, "Thông tin chưa hợp lệ")));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [body, bodyReady]);

  function chooseGoal(g: GoalType) {
    const w = Number(weight);
    let target = w;
    if (plan && g === plan.suggestion.goalType) target = plan.suggestion.targetWeight;
    else if (g === "lose") target = Math.round((w - 3) * 10) / 10;
    else if (g === "gain") target = Math.round((w + 3) * 10) / 10;
    setGoalType(g);
    setTargetWeight(String(target));
    setWeeklyRate(g === "maintain" ? 0 : g === "gain" ? 0.25 : 0.5);
  }

  function next() {
    // Sang bước Mục tiêu lần đầu: chọn sẵn mục tiêu gợi ý theo BMI
    if (step === 0 && !goalType && plan) chooseGoal(plan.suggestion.goalType);
    setStep(step + 1);
  }

  const canNext = [bodyReady && Boolean(bmi), Boolean(goalType), true, true, Boolean(plan)][step];

  async function finish() {
    try {
      setSaving(true);
      setError("");
      await dietApi.savePlan(body);
      void navigate("/", { replace: true });
    } catch (err) {
      setError(errorText(err, "Không lưu được kế hoạch"));
    } finally {
      setSaving(false);
    }
  }

  const rates = options?.weeklyRates[(goalType || "lose") as GoalType] || [];

  return (
    <div className="min-h-svh bg-gray-50 dark:bg-gray-950">
      <PageMeta title="Thiết lập kế hoạch | DietCare" description="Thiết lập BMI, mục tiêu và calo mỗi ngày" />

      <div className="mx-auto flex min-h-svh max-w-xl flex-col px-4 pb-28 pt-6">
        <div className="mb-5 flex items-center justify-between">
          <span className="text-xl font-bold text-green-700 dark:text-green-400">DietCare</span>
          <Link
            to="/"
            onClick={() => {
              try {
                sessionStorage.setItem("skip-start", "1");
              } catch {
                /* bỏ qua */
              }
            }}
            className="text-sm text-gray-500 hover:text-gray-800 dark:text-gray-400"
          >
            Để sau
          </Link>
        </div>

        {/* Thanh tiến độ */}
        <div className="mb-2 flex gap-1.5">
          {STEPS.map((s, i) => (
            <div key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-green-600" : "bg-gray-200 dark:bg-gray-800"}`} />
          ))}
        </div>
        <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">
          Bước {step + 1}/{STEPS.length}: {STEPS[step]}
        </p>

        {loading && <p className="text-gray-500">Đang tải...</p>}

        {!loading && step === 0 && (
          <section className="space-y-5">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Chỉ số cơ thể của bạn</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">Dùng để tính BMI và năng lượng cơ thể cần mỗi ngày.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                Chiều cao (cm)
                <input type="number" inputMode="decimal" min={100} max={230} value={height} onChange={(e) => setHeight(e.target.value)} className={inputClass} placeholder="165" autoFocus />
              </label>
              <label className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                Cân nặng (kg)
                <input type="number" inputMode="decimal" min={25} max={300} step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className={inputClass} placeholder="60" />
              </label>
              <label className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                Tuổi
                <input type="number" inputMode="numeric" min={10} max={100} value={age} onChange={(e) => setAge(e.target.value)} className={inputClass} placeholder="20" />
              </label>
              <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                Giới tính
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["male", "Nam"],
                      ["female", "Nữ"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setGender(value)}
                      className={`rounded-xl border py-3 text-lg font-medium ${
                        gender === value
                          ? "border-green-600 bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300"
                          : "border-gray-300 text-gray-700 dark:border-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {bmi && (
              <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
                <p className="text-sm text-gray-500 dark:text-gray-400">Chỉ số BMI của bạn</p>
                <div className="mt-1 flex items-center gap-3">
                  <span className="text-4xl font-bold text-gray-900 dark:text-white">{fmt(bmi.bmi, 1)}</span>
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${BMI_COLORS[bmi.key] || ""}`}>{bmi.label}</span>
                </div>
                {plan && Math.abs(plan.bmi - bmi.bmi) < 0.15 && (
                  <p className="mt-3 text-sm text-gray-700 dark:text-gray-300">
                    Cân nặng khỏe mạnh với chiều cao này: <b>{fmt(plan.healthyWeight.min, 1)} – {fmt(plan.healthyWeight.max, 1)} kg</b>. {plan.bmiAdvice}
                  </p>
                )}
                <p className="mt-2 text-xs text-gray-500">Ngưỡng BMI cho người châu Á: dưới 18,5 thiếu cân, 18,5 đến 22,9 bình thường, từ 23 thừa cân.</p>
              </div>
            )}
          </section>
        )}

        {!loading && step === 1 && (
          <section className="space-y-5">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Mục tiêu của bạn là gì?</h1>
              {plan && (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Với BMI {fmt(plan.bmi, 1)} ({plan.bmiLabel}), gợi ý cho bạn: <b>{GOAL_LABELS[plan.suggestion.goalType]}</b>.
                </p>
              )}
            </div>
            <div className="grid gap-3">
              {(["lose", "maintain", "gain"] as GoalType[]).map((g) => (
                <button key={g} type="button" onClick={() => chooseGoal(g)} className={choiceClass(goalType === g)}>
                  <span className="text-lg font-semibold text-gray-800 dark:text-white">{GOAL_LABELS[g]}</span>
                  {plan?.suggestion.goalType === g && (
                    <span className="ms-2 rounded-full bg-green-600 px-2 py-0.5 text-xs font-semibold text-white">Gợi ý theo BMI</span>
                  )}
                </button>
              ))}
            </div>

            {goalType && goalType !== "maintain" && (
              <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
                <label className="block space-y-1 text-sm text-gray-600 dark:text-gray-400">
                  Cân nặng mong muốn (kg)
                  <input type="number" step="0.5" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} className={inputClass} />
                </label>
                <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                  Tốc độ mỗi tuần
                  <div className="grid grid-cols-2 gap-2">
                    {rates.map((r) => (
                      <button key={r} type="button" onClick={() => setWeeklyRate(r)} className={choiceClass(weeklyRate === r)}>
                        <span className="block font-semibold text-gray-800 dark:text-white">{String(r).replace(".", ",")} kg/tuần</span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">{RATE_LABELS[String(r)]}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {plan?.warnings.map((w) => (
                  <p key={w} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                    {w}
                  </p>
                ))}
              </div>
            )}
          </section>
        )}

        {!loading && step === 2 && (
          <section className="space-y-5">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Mức vận động hằng ngày</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">Càng vận động nhiều, cơ thể càng cần nhiều năng lượng.</p>
            </div>
            <div className="grid gap-3">
              {options?.activities.map((a) => (
                <button key={a.key} type="button" onClick={() => setActivity(a.key)} className={choiceClass(activity === a.key)}>
                  <span className="block font-semibold text-gray-800 dark:text-white">{a.label}</span>
                  <span className="text-sm text-gray-500 dark:text-gray-400">{ACTIVITY_HINTS[a.key]}</span>
                </button>
              ))}
            </div>
            <div className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
              Bệnh lý cần lưu ý (nếu có)
              <div className="flex flex-wrap gap-2">
                {CONDITIONS.map((c) => {
                  const on = conditions.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setConditions(on ? conditions.filter((x) => x !== c) : [...conditions, c])}
                      className={`rounded-full border px-3 py-1.5 ${
                        on
                          ? "border-green-600 bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300"
                          : "border-gray-300 text-gray-700 dark:border-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {!loading && step === 3 && (
          <section className="space-y-5">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Nhịp sinh hoạt của bạn</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">Giờ ăn và số bữa sẽ xếp theo giờ thức, giờ ngủ của bạn.</p>
            </div>
            <div className="grid gap-3">
              {options?.chronotypes.map((c) => (
                <button key={c.key} type="button" onClick={() => setChronotype(c.key)} className={choiceClass(chronotype === c.key)}>
                  <span className="block font-semibold text-gray-800 dark:text-white">{c.label}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Dậy {c.wake} · Ngủ {c.sleep} · {c.slots.map((s) => s.time).join(", ")}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {!loading && step === 4 && plan && (
          <section className="space-y-5">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Calo mục tiêu mỗi ngày</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">Tính từ BMR, mức vận động và mục tiêu bạn đã chọn.</p>
            </div>
            <div className="rounded-2xl bg-green-600 p-6 text-center text-white">
              <p className="text-sm opacity-90">Mỗi ngày nên ăn khoảng</p>
              <p className="text-5xl font-bold">{fmt(plan.dailyCalories)}</p>
              <p className="text-sm opacity-90">kcal</p>
              <p className="mt-3 text-sm">
                Đạm {fmt(plan.macros.protein)} g · Tinh bột {fmt(plan.macros.carbs)} g · Chất béo {fmt(plan.macros.fat)} g
              </p>
            </div>

            <dl className="grid grid-cols-3 gap-3 text-center text-sm">
              <div className="rounded-xl bg-white p-3 dark:bg-white/[0.03]">
                <dt className="text-gray-500 dark:text-gray-400">BMR</dt>
                <dd className="font-semibold text-gray-900 dark:text-white">{fmt(plan.bmr)}</dd>
              </div>
              <div className="rounded-xl bg-white p-3 dark:bg-white/[0.03]">
                <dt className="text-gray-500 dark:text-gray-400">TDEE</dt>
                <dd className="font-semibold text-gray-900 dark:text-white">{fmt(plan.tdee)}</dd>
              </div>
              <div className="rounded-xl bg-white p-3 dark:bg-white/[0.03]">
                <dt className="text-gray-500 dark:text-gray-400">{plan.goalType === "gain" ? "Dư" : "Thâm hụt"}</dt>
                <dd className="font-semibold text-gray-900 dark:text-white">{plan.goalType === "maintain" ? "0" : fmt(plan.dailyDelta)}</dd>
              </div>
            </dl>

            <p className="text-sm text-gray-700 dark:text-gray-300">
              {plan.weeksToGoal > 0 ? (
                <>
                  {GOAL_LABELS[plan.goalType]} từ <b>{fmt(Number(weight), 1)} kg</b> đến <b>{fmt(plan.targetWeight, 1)} kg</b> trong khoảng{" "}
                  <b>{plan.weeksToGoal} tuần</b>
                  {plan.goalDate && ` (dự kiến ${new Date(plan.goalDate).toLocaleDateString("vi-VN")})`}.
                </>
              ) : (
                <>Giữ cân ở mức hiện tại, cân lại mỗi tuần.</>
              )}
            </p>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
              <p className="mb-2 text-sm font-semibold text-gray-800 dark:text-white">Chia theo bữa · {plan.chronotypeLabel}</p>
              <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-800">
                {plan.schedule.map((s) => (
                  <li key={s.key} className="flex justify-between py-2 text-gray-700 dark:text-gray-300">
                    <span>
                      {s.time} · {s.label}
                    </span>
                    <span className="font-semibold">{fmt(s.targetCalories || 0)} kcal</span>
                  </li>
                ))}
              </ul>
            </div>
            {plan.warnings.map((w) => (
              <p key={w} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                {w}
              </p>
            ))}
          </section>
        )}

        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
      </div>

      {/* Nút điều hướng cố định dưới cùng */}
      <div className="fixed inset-x-0 bottom-0 border-t border-gray-200 bg-white/95 p-3 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95">
        <div className="mx-auto flex max-w-xl gap-3">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="rounded-xl border border-gray-300 px-5 py-3 font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200"
            >
              Quay lại
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={!canNext}
              onClick={next}
              className="flex-1 rounded-xl bg-green-600 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-40"
            >
              Tiếp tục
            </button>
          ) : (
            <button
              type="button"
              disabled={!canNext || saving}
              onClick={finish}
              className="flex-1 rounded-xl bg-green-600 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-40"
            >
              {saving ? "Đang lưu..." : "Bắt đầu theo dõi"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
