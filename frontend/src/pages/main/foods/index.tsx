
import { useEffect, useState, type FormEvent } from "react";
import { apiRequest, clearApiCache } from "@/services/api";
import { PageMeta } from "@/components/shared/page-meta";
import { dietApi, errorText } from "@/services/diet";
import { AddFoodForm } from "./add-food-form";

type Food = {
  foodId: string;
  name: string;
  category: string;
  servingSize: number | string;
  servingUnit: string;
  calories: number | string;
  carbs: number | string;
  protein: number | string;
  fat: number | string;
  fiber?: number | string;
  sugar?: number | string;
  sodium?: number | string;
  isVerified: boolean;
  isMine?: boolean;
};

type FoodsResponse = {
  query: string;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  foods: Food[];
};

const PAGE_SIZE = 20;

function formatNumber(value: number | string | undefined) {
  const number = Number(value ?? 0);

  return Number.isFinite(number)
    ? number.toLocaleString("vi-VN", {
        maximumFractionDigits: 2,
      })
    : "0";
}

export default function FoodsPage() {
  const [foods, setFoods] = useState<Food[]>([]);
  const initialQuery = new URLSearchParams(window.location.search).get("q") ?? "";
  const [search, setSearch] = useState(initialQuery);
  const [keyword, setKeyword] = useState(initialQuery);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const params0 = new URLSearchParams(window.location.search);
  const [showForm, setShowForm] = useState(params0.get("add") === "1");
  const [newName] = useState(params0.get("name") ?? "");
  const [mineOnly, setMineOnly] = useState(false);
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);

  async function removeFood(food: Food) {
    if (!window.confirm(`Xóa món "${food.name}"?`)) return;
    try {
      const res = await dietApi.deleteFood(food.foodId);
      setNotice(res.message);
      setReload((n) => n + 1);
    } catch (err) {
      setNotice(errorText(err, "Không xóa được món"));
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadFoods() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
          q: keyword,
        });
        if (mineOnly) params.set("mine", "1");

        const result = await apiRequest<FoodsResponse>(
          `/foods?${params.toString()}`,
        );

        if (!cancelled) {
          setFoods(result.foods ?? []);
          setTotal(result.total ?? 0);
          setTotalPages(result.totalPages ?? 1);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải danh sách thực phẩm.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadFoods();

    return () => {
      cancelled = true;
    };
  }, [page, keyword, mineOnly, reload]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setKeyword(search.trim());
  }

  return (
    <div className="space-y-6">
      <PageMeta title="Danh sách thực phẩm | DietCare" description="Tra cứu dinh dưỡng món ăn Việt, tự thêm món" />
      <div>
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">
          Danh sách thực phẩm
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Tra cứu giá trị dinh dưỡng của món ăn và thành phần. Không có món bạn cần? Tự thêm món của bạn.
        </p>
      </div>

      {notice && (
        <div className="rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-500/10 dark:text-green-300">{notice}</div>
      )}

      {showForm ? (
        <AddFoodForm
          initialName={newName}
          onCancel={() => setShowForm(false)}
          onDone={(food, message) => {
            clearApiCache();
            setShowForm(false);
            setNotice(`${message}. Bạn có thể ghi món này ở Nhật ký ăn.`);
            setSearch(food.name);
            setKeyword(food.name);
            setPage(1);
            setReload((n) => n + 1);
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700"
        >
          + Thêm món của bạn
        </button>
      )}

      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
              Kho thực phẩm
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Tổng số: {total} thực phẩm
            </p>
            <label className="mt-2 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
              <input
                type="checkbox"
                checked={mineOnly}
                onChange={(e) => {
                  setMineOnly(e.target.checked);
                  setPage(1);
                }}
              />
              Chỉ món tôi tự thêm
            </label>
          </div>

          <form
            onSubmit={handleSearch}
            className="flex w-full gap-2 sm:max-w-md"
          >
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm kiếm tên thực phẩm..."
              className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm text-gray-800 outline-none focus:border-brand-500 dark:border-gray-700 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-600"
            >
              Tìm kiếm
            </button>
          </form>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-gray-500">
            Đang tải danh sách thực phẩm...
          </div>
        ) : foods.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-500">
            Không tìm thấy thực phẩm nào.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-gray-600 dark:border-gray-800 dark:bg-white/[0.02] dark:text-gray-400">
                    <th className="px-4 py-3 font-medium">STT</th>
                    <th className="px-4 py-3 font-medium">Tên thực phẩm</th>
                    <th className="px-4 py-3 font-medium">Nhóm</th>
                    <th className="px-4 py-3 font-medium">Khẩu phần</th>
                    <th className="px-4 py-3 text-right font-medium">Calo</th>
                    <th className="px-4 py-3 text-right font-medium">Tinh bột</th>
                    <th className="px-4 py-3 text-right font-medium">Đạm</th>
                    <th className="px-4 py-3 text-right font-medium">Chất béo</th>
                    <th className="px-4 py-3 text-center font-medium">Xác minh</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {foods.map((food, index) => (
                    <tr
                      key={food.foodId}
                      className="text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-4">
                        {(page - 1) * PAGE_SIZE + index + 1}
                      </td>
                      <td className="px-4 py-4 font-medium text-gray-800 dark:text-white">
                        {food.name}
                        {food.isMine && (
                          <button
                            type="button"
                            onClick={() => removeFood(food)}
                            className="ms-2 text-xs font-normal text-red-600 underline dark:text-red-400"
                          >
                            Xóa
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        {food.category || "Chưa phân loại"}
                      </td>
                      <td className="px-4 py-4">
                        {formatNumber(food.servingSize)}{" "}
                        {food.servingUnit}
                      </td>
                      <td className="px-4 py-4 text-right">
                        {formatNumber(food.calories)} kcal
                      </td>
                      <td className="px-4 py-4 text-right">
                        {formatNumber(food.carbs)} g
                      </td>
                      <td className="px-4 py-4 text-right">
                        {formatNumber(food.protein)} g
                      </td>
                      <td className="px-4 py-4 text-right">
                        {formatNumber(food.fat)} g
                      </td>
                      <td className="px-4 py-4 text-center">
                        {food.isMine ? (
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                            Tự thêm
                          </span>
                        ) : food.isVerified ? (
                          <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 dark:bg-green-500/10 dark:text-green-400">
                            Đã xác minh
                          </span>
                        ) : (
                          <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 dark:bg-gray-500/10 dark:text-gray-400">
                            Chưa xác minh
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex flex-col items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-gray-800 sm:flex-row">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Trang {page}/{totalPages} · {total} thực phẩm
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-white"
                >
                  Trước
                </button>

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-white"
                >
                  Sau
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
