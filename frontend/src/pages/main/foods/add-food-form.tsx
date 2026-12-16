import { useEffect, useState, type FormEvent } from "react";
import { dietApi, errorText, fmt, type Food } from "@/services/diet";

const CATEGORIES = [
  "Món tự thêm", "Món nước", "Món khô", "Cơm", "Món mặn", "Món xào", "Món chiên",
  "Canh", "Món rau", "Cháo", "Đồ uống", "Món ăn vặt", "Tráng miệng",
];

type Part = { food: Food; qty: number };

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm text-gray-800 outline-none focus:border-green-600 dark:border-gray-700 dark:text-white";
const labelClass = "space-y-1 text-sm text-gray-600 dark:text-gray-400";

function defaultGrams(food: Food) {
  return food.portions.find((p) => p.isDefault)?.grams ?? food.servingSize;
}
function defaultUnit(food: Food) {
  return food.portions.find((p) => p.isDefault)?.unitName ?? `${food.servingSize} g`;
}
function partLabel(unit: string, qty: number) {
  const q = String(qty).replace(".", ",");
  if (qty === 1) return unit;
  if (/^1 [^(]*$/.test(unit)) return `${q} ${unit.slice(2)}`;
  return `${q} x ${unit}`;
}

/**
 * Form tự thêm món: nhập số liệu từ bao bì/công thức, hoặc ghép từ thành phần có sẵn
 * (ví dụ mì tôm + 2 quả trứng) để hệ thống tự cộng dinh dưỡng.
 */
export function AddFoodForm({
  initialName = "",
  onDone,
  onCancel,
}: {
  initialName?: string;
  onDone: (food: Food, message: string) => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<"manual" | "parts">("manual");
  const [name, setName] = useState(initialName);
  const [category, setCategory] = useState("Món tự thêm");
  const [portionName, setPortionName] = useState("phần");
  const [servingSize, setServingSize] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [parts, setParts] = useState<Part[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Food[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const q = query.trim();
    if (mode !== "parts" || q.length < 2) return;
    const timer = window.setTimeout(() => {
      dietApi.search(q).then((r) => setResults(r.results.slice(0, 6))).catch(() => setResults([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, mode]);

  const total = parts.reduce(
    (acc, p) => {
      const g = defaultGrams(p.food) * p.qty;
      const k = g / p.food.servingSize;
      return {
        grams: acc.grams + g,
        calories: acc.calories + p.food.calories * k,
        protein: acc.protein + p.food.protein * k,
        carbs: acc.carbs + p.food.carbs * k,
        fat: acc.fat + p.food.fat * k,
      };
    },
    { grams: 0, calories: 0, protein: 0, carbs: 0, fat: 0 },
  );

  function addPart(food: Food) {
    setParts((list) => (list.some((p) => p.food.foodId === food.foodId) ? list : [...list, { food, qty: 1 }]));
    setQuery("");
    setResults([]);
  }

  function changeQty(foodId: string, delta: number) {
    setParts((list) =>
      list
        .map((p) => (p.food.foodId === foodId ? { ...p, qty: Math.min(10, p.qty + delta) } : p))
        .filter((p) => p.qty > 0),
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      setSaving(true);
      const base = { name: name.trim(), category, portionName: portionName.trim() };
      const res =
        mode === "parts"
          ? await dietApi.createFood({
              ...base,
              components: parts.map((p) => ({
                foodId: p.food.foodId,
                grams: Math.round(defaultGrams(p.food) * p.qty * 10) / 10,
                label: partLabel(defaultUnit(p.food), p.qty),
              })),
            })
          : await dietApi.createFood({
              ...base,
              servingSize: Number(servingSize),
              calories: Number(calories),
              protein: protein === "" ? 0 : Number(protein),
              carbs: carbs === "" ? 0 : Number(carbs),
              fat: fat === "" ? 0 : Number(fat),
            });
      onDone(res.food, res.message);
    } catch (err) {
      setError(errorText(err, "Không thêm được món"));
    } finally {
      setSaving(false);
    }
  }

  const canSave =
    name.trim().length >= 2 &&
    (mode === "parts" ? parts.length > 0 : Number(servingSize) > 0 && calories !== "" && Number(calories) >= 0);

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-2xl border border-green-200 bg-green-50/40 p-5 dark:border-green-500/30 dark:bg-green-500/5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white">Thêm món của bạn</h2>
        <div className="flex rounded-lg border border-gray-300 p-0.5 text-sm dark:border-gray-700">
          {(
            [
              ["manual", "Nhập số liệu"],
              ["parts", "Ghép từ thành phần"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`rounded-md px-3 py-1.5 ${
                mode === key ? "bg-green-600 text-white" : "text-gray-600 dark:text-gray-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className={`${labelClass} sm:col-span-2`}>
          Tên món *
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={inputClass} placeholder="Ví dụ: Bún ốc nhà làm" />
        </label>
        <label className={labelClass}>
          Nhóm món
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      {mode === "manual" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={labelClass}>
              Đơn vị khẩu phần
              <input value={portionName} onChange={(e) => setPortionName(e.target.value)} maxLength={30} className={inputClass} placeholder="bát, đĩa, cốc, gói..." />
            </label>
            <label className={labelClass}>
              Khối lượng 1 {portionName.trim() || "phần"} (g) *
              <input type="number" min={1} max={3000} value={servingSize} onChange={(e) => setServingSize(e.target.value)} className={inputClass} placeholder="400" />
            </label>
            <label className={labelClass}>
              Calo (kcal) *
              <input type="number" min={0} max={5000} value={calories} onChange={(e) => setCalories(e.target.value)} className={inputClass} placeholder="450" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className={labelClass}>
              Đạm (g)
              <input type="number" min={0} max={1000} step="0.1" value={protein} onChange={(e) => setProtein(e.target.value)} className={inputClass} />
            </label>
            <label className={labelClass}>
              Tinh bột (g)
              <input type="number" min={0} max={1000} step="0.1" value={carbs} onChange={(e) => setCarbs(e.target.value)} className={inputClass} />
            </label>
            <label className={labelClass}>
              Chất béo (g)
              <input type="number" min={0} max={1000} step="0.1" value={fat} onChange={(e) => setFat(e.target.value)} className={inputClass} />
            </label>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Số liệu cho 1 khẩu phần, xem trên bao bì hoặc ước tính. Món tự thêm chỉ bạn nhìn thấy và được đánh dấu "Tự thêm".
          </p>
        </>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={labelClass}>
              Đơn vị khẩu phần
              <input value={portionName} onChange={(e) => setPortionName(e.target.value)} maxLength={30} className={inputClass} placeholder="bát, đĩa..." />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Tìm thành phần hoặc món có sẵn
              <input value={query} onChange={(e) => setQuery(e.target.value)} className={inputClass} placeholder="Ví dụ: mi goi, trung ga, banh pho, thit bo" />
            </label>
          </div>
          {results.length > 0 && (
            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-700 dark:bg-gray-900">
              {results.map((f) => (
                <li key={f.foodId}>
                  <button
                    type="button"
                    onClick={() => addPart(f)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <span className="text-gray-800 dark:text-white">
                      {f.name} <span className="text-xs text-gray-500">· {defaultUnit(f)} · {fmt(f.calories * defaultGrams(f) / f.servingSize)} kcal</span>
                    </span>
                    <span className="font-semibold text-green-700 dark:text-green-400">+ Thêm</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {parts.length > 0 ? (
            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-700 dark:bg-gray-900">
              {parts.map((p) => (
                <li key={p.food.foodId} className="flex items-center gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-gray-800 dark:text-white">{p.food.name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {partLabel(defaultUnit(p.food), p.qty)} · {fmt((p.food.calories * defaultGrams(p.food) * p.qty) / p.food.servingSize)} kcal
                    </p>
                  </div>
                  <button type="button" aria-label={`Giảm ${p.food.name}`} onClick={() => changeQty(p.food.foodId, -0.5)} className="size-8 rounded-lg border border-gray-200 dark:border-gray-700 dark:text-white">
                    −
                  </button>
                  <span className="w-7 text-center text-sm font-semibold dark:text-white">{String(p.qty).replace(".", ",")}</span>
                  <button type="button" aria-label={`Tăng ${p.food.name}`} onClick={() => changeQty(p.food.foodId, 0.5)} className="size-8 rounded-lg border border-gray-200 dark:border-gray-700 dark:text-white">
                    +
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">Chưa có thành phần. Gõ tên ở ô trên để thêm, ví dụ "mi goi" rồi "trung ga".</p>
          )}
          {parts.length > 0 && (
            <p className="rounded-lg bg-white p-3 text-sm text-gray-700 dark:bg-gray-900 dark:text-gray-300">
              1 {portionName.trim() || "phần"} = {fmt(total.grams)} g · <b>{fmt(total.calories)} kcal</b> · Đạm {fmt(total.protein)} g · Tinh bột {fmt(total.carbs)} g · Béo {fmt(total.fat)} g
            </p>
          )}
        </div>
      )}

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200">
          Hủy
        </button>
        <button
          type="submit"
          disabled={!canSave || saving}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
        >
          {saving ? "Đang lưu..." : "Lưu món"}
        </button>
      </div>
    </form>
  );
}
