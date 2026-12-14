import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { PageMeta } from "@/components/shared/page-meta";
import {
  BMI_COLORS,
  GOAL_LABELS,
  dietApi,
  errorText,
  fmt,
  type Activity,
  type Chronotype,
  type ChronotypeOption,
  type Gender,
  type GoalType,
  type HealthResponse,
  type MealType,
  type Plan,
  type ScheduleSlot,
} from "@/services/diet";

const CONDITIONS = ["Tiểu đường", "Tăng huyết áp", "Mỡ máu cao", "Gout", "Dạ dày"];

const RATE_LABELS: Record<string, string> = {
  "0.25": "Nhẹ nhàng",
  "0.5": "Khuyên dùng",
  "0.75": "Nhanh",
  "1": "Rất nhanh",
};

const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: "Bữa sáng",
  lunch: "Bữa trưa",
  dinner: "Bữa tối",
  snack: "Bữa phụ",
};

type Form = {
  age: string;
  gender: Gender | "";
  height: string;
  weight: string;
  activityLevel: Activity;
  medicalConditions: string[];
  goalType: GoalType | "";
  targetWeight: string;
  weeklyRate: number | null;
  chronotype: Chronotype;
  schedule: ScheduleSlot[] | null; // null = dùng lịch mẫu
};

const emptyForm: Form = {
  age: "",
  gender: "",
  height: "",
  weight: "",
  activityLevel: "light",
  medicalConditions: [],
  goalType: "",
  targetWeight: "",
  weeklyRate: null,
  chronotype: "office",
  schedule: null,
};

function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-600/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white";

// Thanh BMI 15 - 35 với các vùng màu
function BmiScale({ bmi }: { bmi: number }) {
  const pos = Math.min(Math.max(((bmi - 15) / 20) * 100, 0), 100);
  const zones = [
    { from: 15, to: 18.5, color: "bg-sky-400", label: "Thiếu cân" },
    { from: 18.5, to: 23, color: "bg-green-500", label: "Bình thường" },
    { from: 23, to: 25, color: "bg-amber-400", label: "Thừa cân" },
    { from: 25, to: 30, color: "bg-orange-500", label: "Béo phì I" },
    { from: 30, to: 35, color: "bg-red-500", label: "Béo phì II" },
  ];
  return (
    <div>
      <div className="relative mt-6 flex h-3 overflow-hidden rounded-full">
        {zones.map((z) => (
          <div key={z.from} className={z.color} style={{ width: `${((z.to - z.from) / 20) * 100}%` }} />
        ))}
      </div>
      <div className="relative h-0">
        <div
          className="absolute -top-6 size-0 -translate-x-1/2 border-x-[7px] border-t-[9px] border-x-transparent border-t-gray-900 dark:border-t-white"
          style={{ left: `${pos}%` }}
        />
      </div>
      <div className="mt-1 flex text-[11px] text-gray-500 dark:text-gray-400">
        {zones.map((z) => (
          <span key={z.from} style={{ width: `${((z.to - z.from) / 20) * 100}%` }} className="truncate">
            {z.from}
          </span>
        ))}
      </div>
    </div>
  );
}

// Biểu đồ lộ trình cân nặng (dự kiến + thực tế)
function RoadmapChart({
  start,
  plan,
  weights,
}: {
  start: number;
  plan: Plan;
  weights: { date: string; weight: number }[];
}) {
  const points = [{ week: 0, weight: start }, ...plan.roadmap.map((r) => ({ week: r.week, weight: r.weight }))];
  const maxWeek = Math.max(plan.weeksToGoal, 1);
  const all = [...points.map((p) => p.weight), ...weights.map((w) => w.weight)];
  const min = Math.min(...all) - 1;
  const max = Math.max(...all) + 1;
  const W = 600;
  const H = 180;
  const x = (week: number) => 40 + (week / maxWeek) * (W - 60);
  const y = (w: number) => 15 + ((max - w) / (max - min)) * (H - 40);
  const firstDate = weights[0]?.date;
  const weekOf = (date: string) =>
    firstDate ? (new Date(date).getTime() - new Date(firstDate).getTime()) / (7 * 86400000) : 0;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full" role="img" aria-label="Lộ trình cân nặng">
      {[min + 1, (min + max) / 2, max - 1].map((v) => (
        <g key={v}>
          <line x1={40} x2={W - 20} y1={y(v)} y2={y(v)} className="stroke-gray-200 dark:stroke-gray-700" />
          <text x={4} y={y(v) + 4} className="fill-gray-500 text-[11px]">
            {v.toFixed(1)}
          </text>
        </g>
      ))}
      <polyline
        fill="none"
        strokeWidth={2.5}
        strokeDasharray="6 4"
        className="stroke-green-500"
        points={points.map((p) => `${x(p.week)},${y(p.weight)}`).join(" ")}
      />
      {points.map((p) => (
        <circle key={p.week} cx={x(p.week)} cy={y(p.weight)} r={3} className="fill-green-600" />
      ))}
      {weights.map((w) => (
        <circle key={w.date} cx={x(Math.min(weekOf(w.date), maxWeek))} cy={y(w.weight)} r={5} className="fill-blue-600" />
      ))}
      <text x={x(0)} y={H - 4} className="fill-gray-500 text-[11px]">
        Hôm nay
      </text>
      <text x={x(maxWeek) - 50} y={H - 4} className="fill-gray-500 text-[11px]">
        Tuần {maxWeek}
      </text>
    </svg>
  );
}

export default function PlanPage() {
  const [data, setData] = useState<HealthResponse | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [weights, setWeights] = useState<{ date: string; weight: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewError, setPreviewError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [newWeight, setNewWeight] = useState("");
  const firstLoad = useRef(true);

  // Tải hồ sơ + kế hoạch đã lưu
  useEffect(() => {
    dietApi
      .health()
      .then((res) => {
        setData(res);
        const p = res.profile;
        const pl = res.plan;
        setForm({
          age: p?.age != null ? String(p.age) : "",
          gender: p?.gender || "",
          height: p?.height != null ? String(p.height) : "",
          weight: p?.weight != null ? String(p.weight) : "",
          activityLevel: p?.activity_level || "light",
          medicalConditions: p?.medical_conditions || [],
          goalType: res.configured && pl ? pl.goalType : "",
          targetWeight: res.configured && pl ? String(pl.targetWeight) : "",
          weeklyRate: res.configured && pl ? pl.weeklyRate : null,
          chronotype: pl?.chronotype || p?.chronotype || "office",
          schedule: res.configured && p?.meal_schedule ? p.meal_schedule : null,
        });
        if (pl) setPlan(pl);
        setWeights(res.weights || []);
      })
      .catch((err) => setError(errorText(err, "Không tải được kế hoạch")))
      .finally(() => setLoading(false));
  }, []);

  const body = useMemo(() => {
    const b: Record<string, unknown> = {
      age: form.age === "" ? null : Number(form.age),
      gender: form.gender || null,
      height: form.height === "" ? null : Number(form.height),
      weight: form.weight === "" ? null : Number(form.weight),
      activityLevel: form.activityLevel,
      medicalConditions: form.medicalConditions,
      chronotype: form.chronotype,
      schedule: form.schedule,
    };
    if (form.goalType) b.goalType = form.goalType;
    if (form.targetWeight !== "") b.targetWeight = Number(form.targetWeight);
    if (form.weeklyRate != null) b.weeklyRate = form.weeklyRate;
    return b;
  }, [form]);

  const ready = Boolean(form.age && form.gender && form.height && form.weight);

  // Tính thử mỗi khi đổi thông tin (chờ 400 ms)
  useEffect(() => {
    if (loading || !ready) return;
    if (firstLoad.current) {
      firstLoad.current = false;
      if (plan) return;
    }
    const timer = window.setTimeout(() => {
      dietApi
        .preview(body)
        .then((res) => {
          setPlan(res.plan);
          setPreviewError("");
        })
        .catch((err) => setPreviewError(errorText(err, "Thông tin chưa hợp lệ")));
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, loading, ready]);

  function update<K extends keyof Form>(key: K, value: Form[K]) {
    setSaved("");
    setForm((f) => ({ ...f, [key]: value }));
  }

  function chooseGoal(goal: GoalType) {
    const w = Number(form.weight);
    let target = w;
    if (plan && goal === plan.suggestion.goalType) target = plan.suggestion.targetWeight;
    else if (goal === "lose") target = Math.round((w - 3) * 10) / 10;
    else if (goal === "gain") target = Math.round((w + 3) * 10) / 10;
    setSaved("");
    setForm((f) => ({
      ...f,
      goalType: goal,
      targetWeight: String(target),
      weeklyRate: goal === "maintain" ? 0 : goal === "gain" ? 0.25 : 0.5,
    }));
  }

  function chooseChronotype(option: ChronotypeOption) {
    setSaved("");
    setForm((f) => ({ ...f, chronotype: option.key, schedule: null }));
  }

  const schedule: ScheduleSlot[] = form.schedule || plan?.schedule || [];

  function editSlot(index: number, patch: Partial<ScheduleSlot>) {
    const next = schedule.map((s, i) => (i === index ? { ...s, ...patch } : s));
    update("schedule", next.map(({ targetCalories, ...s }) => s));
  }

  function addSlot() {
    if (schedule.length >= 6) return;
    const next = [...schedule.map(({ targetCalories, ...s }) => s), {
      key: `custom_${Date.now() % 100000}`,
      label: "Bữa phụ",
      time: "15:00",
      share: 0.1,
      mealType: "snack" as MealType,
    }];
    update("schedule", next);
  }

  function removeSlot(index: number) {
    if (schedule.length <= 2) return;
    update(
      "schedule",
      schedule.filter((_, i) => i !== index).map(({ targetCalories, ...s }) => s),
    );
  }

  async function save() {
    try {
      setSaving(true);
      setError("");
      const res = await dietApi.savePlan(body);
      setPlan(res.plan);
      setWeights(res.weights);
      setForm((f) => ({
        ...f,
        goalType: res.plan.goalType,
        targetWeight: String(res.plan.targetWeight),
        weeklyRate: res.plan.weeklyRate,
      }));
      setSaved("Đã lưu kế hoạch. Chỉ tiêu calo và lịch ăn đã được cập nhật.");
    } catch (err) {
      setError(errorText(err, "Không lưu được kế hoạch"));
    } finally {
      setSaving(false);
    }
  }

  async function logWeight() {
    const w = Number(newWeight);
    if (!w) return;
    try {
      const res = await dietApi.logWeight(w);
      setWeights(res.weights);
      setNewWeight("");
      update("weight", String(w));
    } catch (err) {
      setError(errorText(err, "Không ghi được cân nặng"));
    }
  }

  if (loading) {
    return <p className="p-6 text-gray-500">Đang tải kế hoạch...</p>;
  }

  const rates = data?.options.weeklyRates[(form.goalType || plan?.goalType || "lose") as GoalType] || [];
  const goal = (form.goalType || plan?.goalType) as GoalType | undefined;

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-24">
      <PageMeta title="Kế hoạch của tôi | DietCare" description="BMI, mục tiêu cân nặng và lịch ăn cá nhân" />

      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Kế hoạch của tôi</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Trình tự: chỉ số cơ thể, BMI, mục tiêu, calo mục tiêu mỗi ngày, rồi lịch ăn theo nhịp sinh hoạt.{" "}
          <Link to="/start" className="text-green-700 underline dark:text-green-400">Thiết lập lại từng bước</Link>
        </p>
      </div>

      {!data?.configured && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-300">
          Mới dùng lần đầu? <Link to="/start" className="font-semibold underline">Thiết lập theo từng bước</Link> (chỉ số cơ thể, mục tiêu, vận động, nhịp sinh hoạt, calo mục tiêu).
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 1. Thông tin cơ thể */}
      <Card title="1. Thông tin cơ thể">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
            Tuổi
            <input type="number" inputMode="numeric" min={10} max={100} value={form.age} onChange={(e) => update("age", e.target.value)} className={inputClass} />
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
                  onClick={() => update("gender", value)}
                  className={`rounded-lg border py-2.5 font-medium ${
                    form.gender === value
                      ? "border-green-600 bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300"
                      : "border-gray-300 text-gray-700 dark:border-gray-700 dark:text-gray-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <label className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
            Chiều cao (cm)
            <input type="number" inputMode="decimal" min={100} max={230} value={form.height} onChange={(e) => update("height", e.target.value)} className={inputClass} />
          </label>
          <label className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
            Cân nặng (kg)
            <input type="number" inputMode="decimal" min={25} max={300} step="0.1" value={form.weight} onChange={(e) => update("weight", e.target.value)} className={inputClass} />
          </label>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <label className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
            Mức vận động
            <select value={form.activityLevel} onChange={(e) => update("activityLevel", e.target.value as Activity)} className={inputClass}>
              {data?.options.activities.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
            Bệnh lý (nếu có)
            <div className="flex flex-wrap gap-2">
              {CONDITIONS.map((c) => {
                const on = form.medicalConditions.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      update(
                        "medicalConditions",
                        on ? form.medicalConditions.filter((x) => x !== c) : [...form.medicalConditions, c],
                      )
                    }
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
        </div>
        {previewError && <p className="mt-3 text-sm text-red-600">{previewError}</p>}
      </Card>

      {ready && plan && (
        <>
          {/* 2. BMI */}
          <Card title="2. Chỉ số BMI">
            <div className="flex items-end gap-3">
              <span className="text-4xl font-bold text-gray-900 dark:text-white">{fmt(plan.bmi, 1)}</span>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${BMI_COLORS[plan.bmiCategory] || ""}`}>
                {plan.bmiLabel}
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              BMI = cân nặng / (chiều cao m)² · chuẩn cho người châu Á
            </p>
            <BmiScale bmi={plan.bmi} />
            <p className="mt-4 text-sm text-gray-700 dark:text-gray-300">
              Cân nặng khỏe mạnh với chiều cao của bạn: <b>{fmt(plan.healthyWeight.min, 1)} – {fmt(plan.healthyWeight.max, 1)} kg</b>.{" "}
              {plan.bmiAdvice}
            </p>
          </Card>

          {/* 3. Mục tiêu */}
          <Card
            title="3. Mục tiêu cân nặng"
            right={
              plan.suggestion.goalType !== goal ? (
                <button type="button" onClick={() => chooseGoal(plan.suggestion.goalType)} className="text-sm text-green-700 underline">
                  Dùng gợi ý theo BMI: {GOAL_LABELS[plan.suggestion.goalType]}
                </button>
              ) : (
                <span className="text-xs text-gray-500">Gợi ý theo BMI</span>
              )
            }
          >
            <div className="grid grid-cols-3 gap-2">
              {(["lose", "maintain", "gain"] as GoalType[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => chooseGoal(g)}
                  className={`rounded-xl border py-3 font-semibold ${
                    goal === g
                      ? "border-green-600 bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300"
                      : "border-gray-300 text-gray-700 dark:border-gray-700 dark:text-gray-300"
                  }`}
                >
                  {GOAL_LABELS[g]}
                </button>
              ))}
            </div>

            {goal !== "maintain" && (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <label className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                  Cân nặng mong muốn (kg)
                  <input
                    type="number"
                    step="0.5"
                    value={form.targetWeight || String(plan.targetWeight)}
                    onChange={(e) => update("targetWeight", e.target.value)}
                    className={inputClass}
                  />
                </label>
                <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                  Tốc độ
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {rates.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => update("weeklyRate", r)}
                        className={`rounded-lg border px-2 py-2 text-center ${
                          (form.weeklyRate ?? plan.weeklyRate) === r
                            ? "border-green-600 bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300"
                            : "border-gray-300 text-gray-700 dark:border-gray-700 dark:text-gray-300"
                        }`}
                      >
                        <span className="block font-semibold">{String(r).replace(".", ",")} kg/tuần</span>
                        <span className="text-xs">{RATE_LABELS[String(r)]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {plan.warnings.map((w) => (
              <p key={w} className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                {w}
              </p>
            ))}
          </Card>

          {/* 4. Calo mục tiêu */}
          <Card title="4. Calo mục tiêu mỗi ngày">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-gray-500 dark:text-gray-400">BMR (nghỉ ngơi)</dt>
                <dd className="text-xl font-semibold text-gray-900 dark:text-white">{fmt(plan.bmr)} kcal</dd>
              </div>
              <div>
                <dt className="text-gray-500 dark:text-gray-400">TDEE (cả ngày)</dt>
                <dd className="text-xl font-semibold text-gray-900 dark:text-white">{fmt(plan.tdee)} kcal</dd>
              </div>
              <div className="col-span-2 rounded-xl bg-green-50 p-4 dark:bg-green-500/10">
                <dt className="text-green-800 dark:text-green-300">Chỉ tiêu mỗi ngày</dt>
                <dd className="text-3xl font-bold text-green-700 dark:text-green-300">{fmt(plan.dailyCalories)} kcal</dd>
                <p className="mt-1 text-xs text-green-800 dark:text-green-300">
                  Đạm {fmt(plan.macros.protein)} g · Tinh bột {fmt(plan.macros.carbs)} g · Chất béo {fmt(plan.macros.fat)} g
                  {plan.goalType !== "maintain" && ` · ${plan.goalType === "lose" ? "thâm hụt" : "dư"} ${fmt(plan.dailyDelta)} kcal/ngày`}
                </p>
              </div>
            </dl>
          </Card>

          {/* 5. Lịch ăn theo nhịp sinh hoạt */}
          <Card title="5. Lịch ăn theo nhịp sinh hoạt">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {data?.options.chronotypes.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => chooseChronotype(c)}
                  className={`rounded-xl border p-3 text-left ${
                    form.chronotype === c.key
                      ? "border-green-600 bg-green-50 dark:bg-green-500/10"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                >
                  <p className="font-semibold text-gray-800 dark:text-white">{c.label}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Dậy {c.wake} · Ngủ {c.sleep}
                  </p>
                  <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">{c.description}</p>
                </button>
              ))}
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-gray-500 dark:text-gray-400">
                    <th className="py-2 font-medium">Tên bữa</th>
                    <th className="py-2 font-medium">Giờ</th>
                    <th className="py-2 font-medium">Loại</th>
                    <th className="py-2 font-medium">Tỉ lệ</th>
                    <th className="py-2 text-right font-medium">Calo</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {schedule.map((slot, i) => (
                    <tr key={slot.key} className="border-t border-gray-100 dark:border-gray-800">
                      <td className="py-2 pr-2">
                        <input value={slot.label} onChange={(e) => editSlot(i, { label: e.target.value })} className={`${inputClass} py-1.5`} />
                      </td>
                      <td className="py-2 pr-2">
                        <input type="time" value={slot.time} onChange={(e) => editSlot(i, { time: e.target.value })} className={`${inputClass} py-1.5`} />
                      </td>
                      <td className="py-2 pr-2">
                        <select value={slot.mealType} onChange={(e) => editSlot(i, { mealType: e.target.value as MealType })} className={`${inputClass} py-1.5`}>
                          {Object.entries(MEAL_TYPE_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-2">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={5}
                            max={60}
                            step={5}
                            value={Math.round(slot.share * 100)}
                            onChange={(e) => editSlot(i, { share: Number(e.target.value) / 100 })}
                            className={`${inputClass} w-20 py-1.5`}
                          />
                          %
                        </div>
                      </td>
                      <td className="py-2 text-right font-semibold text-gray-800 dark:text-white">
                        {fmt(slot.targetCalories ?? Math.round((plan.dailyCalories * slot.share) / 10) * 10)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          disabled={schedule.length <= 2}
                          onClick={() => removeSlot(i)}
                          className="rounded px-2 text-gray-400 hover:text-red-600 disabled:opacity-30"
                          aria-label={`Xóa ${slot.label}`}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-sm">
              <button type="button" onClick={addSlot} disabled={schedule.length >= 6} className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300">
                + Thêm bữa
              </button>
              {form.schedule && (
                <button type="button" onClick={() => update("schedule", null)} className="text-green-700 underline">
                  Dùng lại lịch mẫu
                </button>
              )}
              <span className="text-gray-500 dark:text-gray-400">Tỉ lệ sẽ tự cân lại để tổng bằng 100%.</span>
            </div>
          </Card>

          {/* 6. Lộ trình */}
          <Card title="6. Lộ trình dự kiến">
            {plan.weeksToGoal > 0 ? (
              <>
                <p className="text-sm text-gray-700 dark:text-gray-300">
                  {GOAL_LABELS[plan.goalType]} từ <b>{fmt(Number(form.weight), 1)} kg</b> đến{" "}
                  <b>{fmt(plan.targetWeight, 1)} kg</b> trong khoảng <b>{plan.weeksToGoal} tuần</b>
                  {plan.goalDate && ` (dự kiến ${new Date(plan.goalDate).toLocaleDateString("vi-VN")})`}.
                </p>
                <RoadmapChart start={Number(form.weight)} plan={plan} weights={weights} />
                <div className="flex flex-wrap gap-2 text-xs">
                  {plan.roadmap.map((r) => (
                    <span key={r.week} className="rounded-lg bg-gray-100 px-2.5 py-1 text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                      Tuần {r.week}: {fmt(r.weight, 1)} kg · BMI {fmt(r.bmi, 1)}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-gray-700 dark:text-gray-300">
                Mục tiêu giữ cân: ăn khoảng {fmt(plan.dailyCalories)} kcal mỗi ngày và cân lại mỗi tuần.
              </p>
            )}

            {data?.configured && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 text-sm dark:border-gray-800">
                <span className="text-gray-600 dark:text-gray-400">Cân nặng hôm nay:</span>
                <input
                  type="number"
                  step="0.1"
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  placeholder={form.weight}
                  className={`${inputClass} w-28 py-1.5`}
                />
                <button type="button" onClick={logWeight} className="rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700">
                  Ghi cân nặng
                </button>
                <span className="text-xs text-gray-500">Chấm xanh dương trên biểu đồ là cân nặng thực tế.</span>
              </div>
            )}
          </Card>
        </>
      )}

      {/* Nút lưu luôn hiển thị */}
      <div className="fixed inset-x-0 bottom-0 z-9999 border-t border-gray-200 bg-white/95 p-3 backdrop-blur lg:left-[290px] dark:border-gray-800 dark:bg-gray-900/95">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {saved ? (
              <span className="text-green-700 dark:text-green-400">
                {saved} <Link to="/diary" className="font-semibold underline">Mở Nhật ký ăn</Link>
              </span>
            ) : plan && ready ? (
              <>
                {GOAL_LABELS[plan.goalType]} · <b>{fmt(plan.dailyCalories)} kcal/ngày</b> · {plan.chronotypeLabel}
              </>
            ) : (
              "Nhập tuổi, giới tính, chiều cao, cân nặng để xem kế hoạch"
            )}
          </p>
          <button
            type="button"
            onClick={save}
            disabled={!ready || !plan || saving || Boolean(previewError)}
            className="rounded-lg bg-green-600 px-5 py-2.5 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
          >
            {saving ? "Đang lưu..." : "Lưu kế hoạch"}
          </button>
        </div>
      </div>
    </div>
  );
}
