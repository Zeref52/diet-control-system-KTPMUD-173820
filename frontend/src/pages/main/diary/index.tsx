import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { PageMeta } from "@/components/shared/page-meta";
import {
  dietApi,
  errorText,
  fmt,
  formatDateVi,
  shiftDate,
  toDateString,
  type DiaryDay,
  type DiaryMeal,
  type ComponentInput,
  type Food,
  type Portion,
} from "@/services/diet";

function defaultPortion(food: Food): Portion | undefined {
  if (food.lastPortion) {
    const last = food.portions.find((p) => p.unitName === food.lastPortion);
    if (last) return last;
  }
  return food.portions.find((p) => p.isDefault) || food.portions[0];
}

function kcalFor(food: Food, grams: number) {
  return Math.round((food.calories * grams) / (food.servingSize || 100));
}

function ProgressBar({ value, max }: { value: number; max: number | null | undefined }) {
  const pct = max ? Math.min((value / max) * 100, 100) : 0;
  const over = max ? value > max : false;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
      <div
        className={`h-full rounded-full transition-all ${over ? "bg-red-500" : "bg-green-500"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

// Nhãn thành phần theo số lượng: "1 quả" x 2 -> "2 quả"; "1 phần (190 g)" x 1,5 -> "1,5 x 1 phần (190 g)"
function partLabel(unitName: string, qty: number) {
  const q = String(qty).replace(".", ",");
  if (qty === 1) return unitName;
  if (/^1 [^(]*$/.test(unitName)) return `${q} ${unitName.slice(2)}`;
  return `${q} x ${unitName}`;
}

// ------------------------------------------------------------------
// Dòng món ăn: chạm "+" để thêm ngay, chạm tên để chọn khẩu phần
// ------------------------------------------------------------------
function FoodRow({
  food,
  busy,
  onQuickAdd,
  onAdd,
  onAddParts,
}: {
  food: Food;
  busy: boolean;
  onQuickAdd: (food: Food, portion?: Portion) => void;
  onAdd: (food: Food, opts: { portionId?: string; servings?: number; grams?: number }) => void;
  onAddParts: (food: Food, parts: ComponentInput[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const initial = defaultPortion(food);
  const [portionId, setPortionId] = useState(initial?.portionId);
  const [servings, setServings] = useState(1);
  const [gramMode, setGramMode] = useState(false);
  const [grams, setGrams] = useState(String(initial?.grams ?? food.servingSize));
  const parts = food.components ?? [];
  const [partsMode, setPartsMode] = useState(false);
  const [qty, setQty] = useState<number[]>(() => parts.map(() => 1));
  const partsKcal = parts.reduce((sum, c, i) => sum + c.calories * (qty[i] ?? 0), 0);

  const portion = food.portions.find((p) => p.portionId === portionId) || initial;
  const previewGrams = gramMode ? Number(grams) || 0 : (portion?.grams || food.servingSize) * servings;

  return (
    <li className="rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center gap-3 p-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-w-0 flex-1 text-left"
          aria-expanded={open}
        >
          <p className="truncate font-medium text-gray-800 dark:text-white">{food.name}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {initial?.unitName ?? `${food.servingSize} g`} ·{" "}
            {fmt(kcalFor(food, initial?.grams ?? food.servingSize))} kcal
            {food.times ? ` · đã ăn ${food.times} lần` : ""}
            {parts.length ? ` · ${parts.length} thành phần` : ""}
          </p>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onQuickAdd(food, initial)}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green-600 text-xl font-semibold text-white hover:bg-green-700 disabled:opacity-50"
          aria-label={`Thêm ${food.name}`}
        >
          +
        </button>
      </div>

      {open && (
        <div className="space-y-3 border-t border-gray-100 p-3 dark:border-gray-800">
          {partsMode ? (
            <div className="space-y-2">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Thành phần của 1 {initial?.unitName.replace(/^1 /, "") ?? "phần"} (ước tính trung bình). Tăng, giảm hoặc bỏ từng thành phần:
              </p>
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {parts.map((c, i) => (
                  <li key={c.foodId} className="flex items-center gap-2 py-1.5">
                    <div className={`min-w-0 flex-1 ${qty[i] === 0 ? "opacity-40" : ""}`}>
                      <p className="truncate text-sm text-gray-800 dark:text-white">{c.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {qty[i] === 0 ? "Bỏ" : partLabel(c.unitName, qty[i])} · {fmt(c.calories * qty[i])} kcal
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Giảm ${c.name}`}
                      onClick={() => setQty((q) => q.map((v, j) => (j === i ? Math.max(0, v - 0.5) : v)))}
                      className="size-8 rounded-lg border border-gray-200 dark:border-gray-700 dark:text-white"
                    >
                      −
                    </button>
                    <span className="w-7 text-center text-sm font-semibold dark:text-white">
                      {String(qty[i]).replace(".", ",")}
                    </span>
                    <button
                      type="button"
                      aria-label={`Tăng ${c.name}`}
                      onClick={() => setQty((q) => q.map((v, j) => (j === i ? Math.min(5, v + 0.5) : v)))}
                      className="size-8 rounded-lg border border-gray-200 dark:border-gray-700 dark:text-white"
                    >
                      +
                    </button>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Muốn thêm thành phần khác (ví dụ thêm trứng, thêm giò), gõ tên thành phần ở ô tìm kiếm rồi thêm riêng.
              </p>
            </div>
          ) : !gramMode ? (
            <>
              <div className="flex flex-wrap gap-2">
                {food.portions.map((p) => (
                  <button
                    key={p.portionId}
                    type="button"
                    onClick={() => setPortionId(p.portionId)}
                    className={`rounded-lg border px-3 py-1.5 text-sm ${
                      p.portionId === portion?.portionId
                        ? "border-green-600 bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300"
                        : "border-gray-200 text-gray-700 dark:border-gray-700 dark:text-gray-300"
                    }`}
                  >
                    {p.unitName}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600 dark:text-gray-400">Số phần</span>
                <button
                  type="button"
                  onClick={() => setServings((s) => Math.max(0.5, s - 0.5))}
                  className="size-8 rounded-lg border border-gray-200 dark:border-gray-700 dark:text-white"
                >
                  −
                </button>
                <span className="w-8 text-center font-semibold dark:text-white">
                  {String(servings).replace(".", ",")}
                </span>
                <button
                  type="button"
                  onClick={() => setServings((s) => Math.min(10, s + 0.5))}
                  className="size-8 rounded-lg border border-gray-200 dark:border-gray-700 dark:text-white"
                >
                  +
                </button>
              </div>
            </>
          ) : (
            <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
              Khối lượng
              <input
                type="number"
                min={1}
                max={3000}
                inputMode="numeric"
                value={grams}
                onChange={(e) => setGrams(e.target.value)}
                className="w-24 rounded-lg border border-gray-300 px-2 py-1.5 text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              />
              g
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {!partsMode && (
                <button
                  type="button"
                  onClick={() => setGramMode((v) => !v)}
                  className="text-sm text-green-700 underline dark:text-green-400"
                >
                  {gramMode ? "Chọn theo bát / đĩa" : "Nhập theo gram"}
                </button>
              )}
              {parts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPartsMode((v) => !v)}
                  className="text-sm text-green-700 underline dark:text-green-400"
                >
                  {partsMode ? "Thêm nguyên món" : "Chỉnh theo thành phần"}
                </button>
              )}
            </div>
            {partsMode ? (
              <button
                type="button"
                disabled={busy || partsKcal <= 0}
                onClick={() =>
                  onAddParts(
                    food,
                    parts
                      .map((c, i) => ({ foodId: c.foodId, grams: Math.round(c.grams * qty[i] * 10) / 10, label: partLabel(c.unitName, qty[i]) }))
                      .filter((c) => c.grams > 0),
                  )
                }
                className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
              >
                Thêm theo thành phần · {fmt(partsKcal)} kcal
              </button>
            ) : (
            <button
              type="button"
              disabled={busy || previewGrams <= 0}
              onClick={() =>
                onAdd(
                  food,
                  gramMode
                    ? { grams: Number(grams) }
                    : { portionId: portion?.portionId, servings },
                )
              }
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
            >
              Thêm · {fmt(kcalFor(food, previewGrams))} kcal
            </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

// ------------------------------------------------------------------
// Trang nhật ký ăn
// ------------------------------------------------------------------
export default function DiaryPage() {
  const [date, setDate] = useState(toDateString());
  const [day, setDay] = useState<DiaryDay | null>(null);
  const [slotKey, setSlotKey] = useState<string>("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Food[]>([]);
  const [recent, setRecent] = useState<Food[]>([]);
  const [suggested, setSuggested] = useState<Food[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2500);
  }, []);

  // Tải nhật ký theo ngày
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    dietApi
      .getDay(date)
      .then((data) => {
        if (cancelled) return;
        setDay(data);
        setSlotKey((prev) =>
          prev && data.meals.some((m) => m.key === prev) && date !== toDateString()
            ? prev
            : data.currentSlot,
        );
      })
      .catch((err) => !cancelled && setError(errorText(err, "Không tải được nhật ký")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [date]);

  // Món gần đây theo bữa
  useEffect(() => {
    if (!slotKey) return;
    dietApi
      .recent(slotKey)
      .then((data) => {
        setRecent(data.results);
        setSuggested(data.suggested || []);
      })
      .catch(() => undefined);
  }, [slotKey, day?.totals.calories]);

  // Tìm khi đang gõ (chờ 250 ms)
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      dietApi
        .search(q)
        .then((data) => setResults(data.results))
        .catch((err) => setError(errorText(err, "Không tìm được món")))
        .finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const meal: DiaryMeal | undefined = useMemo(
    () => day?.meals.find((m) => m.key === slotKey),
    [day, slotKey],
  );

  async function add(food: Food, opts: { portionId?: string; servings?: number; grams?: number }) {
    if (!meal) return;
    try {
      setBusy(true);
      setError("");
      const res = await dietApi.addItem({ date, slot: meal.key, foodId: food.foodId, ...opts });
      setDay(res.day);
      showToast(`${res.message} vào ${meal.label.toLowerCase()}`);
    } catch (err) {
      setError(errorText(err, "Không thêm được món"));
    } finally {
      setBusy(false);
    }
  }

  async function addParts(food: Food, parts: ComponentInput[]) {
    if (!meal || !parts.length) return;
    try {
      setBusy(true);
      setError("");
      const res = await dietApi.addItem({ date, slot: meal.key, foodId: food.foodId, components: parts });
      setDay(res.day);
      showToast(`${res.message} vào ${meal.label.toLowerCase()}`);
    } catch (err) {
      setError(errorText(err, "Không thêm được món"));
    } finally {
      setBusy(false);
    }
  }

    async function remove(itemId: string) {
    try {
      setBusy(true);
      const res = await dietApi.removeItem(itemId);
      setDay(res.day);
      showToast("Đã xóa món");
    } catch (err) {
      setError(errorText(err, "Không xóa được món"));
    } finally {
      setBusy(false);
    }
  }

  async function repeatYesterday(onlySlot: boolean) {
    try {
      setBusy(true);
      setError("");
      const res = await dietApi.copyDay(shiftDate(date, -1), date, onlySlot ? meal?.key : undefined);
      setDay(res.day);
      showToast(res.message);
    } catch (err) {
      setError(errorText(err, "Không lặp lại được"));
    } finally {
      setBusy(false);
    }
  }

  const goals = day?.goals;
  const totals = day?.totals;
  const showing = query.trim() ? results : recent;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageMeta title="Nhật ký ăn | DietCare" description="Ghi món ăn theo bữa trong ngày" />

      {/* Chọn ngày */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Nhật ký ăn</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Chọn bữa, chạm dấu + để thêm món theo khẩu phần quen thuộc.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 dark:border-gray-800 dark:bg-gray-900">
          <button
            type="button"
            onClick={() => setDate(shiftDate(date, -1))}
            className="rounded-lg px-3 py-1.5 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
            aria-label="Ngày trước"
          >
            ‹
          </button>
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="sr-only"
            id="diary-date"
          />
          <label
            htmlFor="diary-date"
            className="min-w-24 cursor-pointer text-center text-sm font-semibold text-gray-800 dark:text-white"
          >
            {formatDateVi(date)}
          </label>
          <button
            type="button"
            onClick={() => setDate(shiftDate(date, 1))}
            className="rounded-lg px-3 py-1.5 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
            aria-label="Ngày sau"
          >
            ›
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Tổng calo trong ngày */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        {loading && !day ? (
          <p className="text-sm text-gray-500">Đang tải...</p>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Đã ăn</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">
                  {fmt(totals?.calories)}
                  <span className="text-base font-normal text-gray-500"> / {fmt(goals?.calories)} kcal</span>
                </p>
              </div>
              {day?.remaining != null ? (
                <p
                  className={`text-sm font-semibold ${
                    day.remaining < 0 ? "text-red-600" : "text-green-700 dark:text-green-400"
                  }`}
                >
                  {day.remaining < 0
                    ? `Vượt ${fmt(-day.remaining)} kcal`
                    : `Còn lại ${fmt(day.remaining)} kcal`}
                </p>
              ) : (
                <Link to="/plan" className="text-sm font-medium text-green-700 underline">
                  Lập kế hoạch để có chỉ tiêu calo
                </Link>
              )}
            </div>
            <div className="mt-3">
              <ProgressBar value={totals?.calories || 0} max={goals?.calories} />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
              {(
                [
                  ["Đạm", "protein"],
                  ["Tinh bột", "carbs"],
                  ["Chất béo", "fat"],
                ] as const
              ).map(([label, key]) => (
                <div key={key}>
                  <p className="text-gray-500 dark:text-gray-400">{label}</p>
                  <p className="font-semibold text-gray-800 dark:text-white">
                    {fmt(totals?.[key])}
                    <span className="font-normal text-gray-500"> / {fmt(goals?.[key])} g</span>
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Các bữa theo lịch ăn cá nhân */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {day?.meals.map((m) => {
          const active = m.key === slotKey;
          const over = m.targetCalories ? m.calories > m.targetCalories * 1.15 : false;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => setSlotKey(m.key)}
              className={`min-w-36 shrink-0 rounded-xl border p-3 text-left transition ${
                active
                  ? "border-green-600 bg-green-50 dark:bg-green-500/10"
                  : "border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
              }`}
            >
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {m.time}
                {m.key === day.currentSlot && date === toDateString() ? " · bây giờ" : ""}
              </p>
              <p className="font-semibold text-gray-800 dark:text-white">{m.label}</p>
              <p className={`text-xs ${over ? "text-red-600" : "text-gray-500 dark:text-gray-400"}`}>
                {fmt(m.calories)}
                {m.targetCalories ? ` / ${fmt(m.targetCalories)}` : ""} kcal
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Món đã ăn trong bữa */}
        <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 lg:col-span-2 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-white">{meal?.label ?? "Bữa ăn"}</h2>
            <span className="text-sm text-gray-500">{fmt(meal?.calories)} kcal</span>
          </div>

          {meal && meal.items.length === 0 && (
            <div className="space-y-2 rounded-xl bg-gray-50 p-4 text-sm text-gray-600 dark:bg-gray-800/50 dark:text-gray-300">
              <p>Chưa có món nào. Gợi ý cho bữa này khoảng {fmt(meal.targetCalories)} kcal.</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => repeatYesterday(true)}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 font-medium hover:bg-white dark:border-gray-700 dark:hover:bg-gray-900"
                >
                  Ăn giống bữa này hôm qua
                </button>
                <Link
                  to={`/meal-recommendations?mealType=${meal.mealType}`}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 font-medium hover:bg-white dark:border-gray-700 dark:hover:bg-gray-900"
                >
                  Hôm nay ăn gì?
                </Link>
              </div>
            </div>
          )}

          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {meal?.items.map((item) => (
              <li key={item.itemId} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-gray-800 dark:text-white">{item.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {item.portionLabel} · Đ {fmt(item.protein)}g · TB {fmt(item.carbs)}g · B {fmt(item.fat)}g
                  </p>
                </div>
                <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">{fmt(item.calories)}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => remove(item.itemId)}
                  className="rounded-lg px-2 py-1 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                  aria-label={`Xóa ${item.name}`}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>

          {day && day.totals.calories === 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => repeatYesterday(false)}
              className="w-full rounded-lg border border-dashed border-gray-300 py-2 text-sm text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Lặp lại toàn bộ thực đơn hôm qua
            </button>
          )}
        </section>

        {/* Thêm món */}
        <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 lg:col-span-3 dark:border-gray-800 dark:bg-white/[0.03]">
          <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
            Thêm vào {meal?.label.toLowerCase() ?? "bữa"}
          </h2>
          <div className="relative">
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Gõ tên món hoặc thành phần, ví dụ: pho bo, mi tom, trung ga"
              className="w-full rounded-xl border border-gray-300 px-4 py-3 text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-600/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            />
            {searching && <span className="absolute top-3.5 right-4 text-xs text-gray-400">Đang tìm...</span>}
          </div>

          {!query.trim() && (
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
              {recent.length ? "Gần đây" : "Món phổ biến"}
            </p>
          )}

          {query.trim() && !searching && results.length === 0 && (
            <p className="text-sm text-gray-500">
              Không tìm thấy món phù hợp. Thử gõ ngắn hơn, ví dụ "pho", hoặc{" "}
              <Link to={`/foods?add=1&name=${encodeURIComponent(query.trim())}`} className="font-semibold text-green-700 underline dark:text-green-400">
                tự thêm món "{query.trim()}"
              </Link>
              .
            </p>
          )}

          <ul className="space-y-2">
            {(showing.length || query.trim() ? showing : suggested).map((food) => (
              <FoodRow
                key={food.foodId}
                food={food}
                busy={busy}
                onQuickAdd={(f, p) => add(f, { portionId: p?.portionId })}
                onAdd={add}
                onAddParts={addParts}
              />
            ))}
          </ul>

          {!query.trim() && recent.length > 0 && suggested.length > 0 && (
            <>
              <p className="pt-2 text-sm font-medium text-gray-500 dark:text-gray-400">Gợi ý thêm</p>
              <ul className="space-y-2">
                {suggested.slice(0, 4).map((food) => (
                  <FoodRow
                    key={food.foodId}
                    food={food}
                    busy={busy}
                    onQuickAdd={(f, p) => add(f, { portionId: p?.portionId })}
                    onAdd={add}
                    onAddParts={addParts}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {toast && (
        <div className="fixed inset-x-0 bottom-6 z-99999 mx-auto w-fit max-w-[90vw] rounded-xl bg-gray-900 px-4 py-3 text-sm text-white shadow-lg dark:bg-white dark:text-gray-900">
          {toast}
        </div>
      )}
    </div>
  );
}
