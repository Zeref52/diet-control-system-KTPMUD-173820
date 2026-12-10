
import { useEffect, useState, type FormEvent } from "react";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { apiRequest } from "@/services/api";

type GoalType =
  | "balanced"
  | "vegetables"
  | "regular"
  | "tracking"
  | "custom";

type Stage = "recommendations" | "setup" | "tracking";

type GoalPlan = {
  planId: string;
  type: GoalType;
  title: string;
  description: string;
  duration: number;
  startDate: string;
  completedDates: string[];
};

const recommendations: {
  type: GoalType;
  title: string;
  description: string;
  task: string;
}[] = [
  {
    type: "balanced",
    title: "Ăn uống cân bằng",
    description: "Theo dõi và cải thiện sự đa dạng trong các bữa ăn.",
    task: "Ghi lại các bữa ăn và chú ý sự đa dạng thực phẩm.",
  },
  {
    type: "vegetables",
    title: "Tăng cường rau xanh",
    description: "Hình thành thói quen bổ sung rau xanh và trái cây.",
    task: "Theo dõi việc bổ sung rau xanh và trái cây trong bữa ăn.",
  },
  {
    type: "regular",
    title: "Duy trì giờ ăn hợp lý",
    description: "Xây dựng thói quen ăn uống đều đặn.",
    task: "Ghi lại thời gian các bữa ăn trong ngày.",
  },
  {
    type: "tracking",
    title: "Theo dõi dinh dưỡng",
    description: "Tạo thói quen ghi lại món ăn và khẩu phần.",
    task: "Ghi lại các món ăn và khẩu phần đã sử dụng.",
  },
  {
    type: "custom",
    title: "Mục tiêu của riêng tôi",
    description: "Tự thiết lập mục tiêu phù hợp với nhu cầu cá nhân.",
    task: "Thực hiện và ghi nhận tiến độ mục tiêu cá nhân.",
  },
];

function todayString() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("vi-VN");
}

function getDayDifference(start: string, end: string) {
  return Math.floor(
    (new Date(`${end}T00:00:00`).getTime() -
      new Date(`${start}T00:00:00`).getTime()) /
      86400000,
  );
}

export default function FormElementsPage() {
  const [stage, setStage] = useState<Stage>("recommendations");
  const [selectedType, setSelectedType] = useState<GoalType>("balanced");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("30");
  const [plan, setPlan] = useState<GoalPlan | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Tải kế hoạch từ backend khi mở trang
  useEffect(() => {
    async function loadPlan() {
      try {
        setLoading(true);
        setError("");

        const data = await apiRequest<{ plan: GoalPlan | null }>("/plans");

        if (data.plan) {
          setPlan(data.plan);
          setStage("tracking");
        } else {
          setPlan(null);
          setStage("recommendations");
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải kế hoạch.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadPlan();
  }, []);

  const selectedRecommendation = recommendations.find(
    (item) => item.type === selectedType,
  );

  const elapsedDays = plan
    ? Math.max(0, getDayDifference(plan.startDate, todayString()))
    : 0;

  const completedCount = plan?.completedDates.length ?? 0;

  const progress = plan
    ? Math.min(100, Math.round((completedCount / plan.duration) * 100))
    : 0;

  const currentDay = plan
    ? Math.min(plan.duration, elapsedDays + 1)
    : 0;

  const todayCompleted =
    plan?.completedDates.includes(todayString()) ?? false;

  function chooseRecommendation(type: GoalType) {
    const recommendation = recommendations.find(
      (item) => item.type === type,
    );

    if (!recommendation) return;

    setSelectedType(type);
    setTitle(recommendation.title);
    setDescription(recommendation.description);
    setMessage("");
    setError("");
    setStage("setup");
  }

  // Tạo kế hoạch và lưu vào PostgreSQL
  async function createPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const days = Number(duration);

    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setError("Thời hạn phải từ 1 đến 365 ngày.");
      return;
    }

    if (!title.trim() || !description.trim()) {
      setError("Vui lòng nhập đầy đủ tên và nội dung mục tiêu.");
      return;
    }

    try {
      setSaving(true);

      const data = await apiRequest<{ plan: GoalPlan }>("/plans", {
        method: "POST",
        body: JSON.stringify({
          type: selectedType,
          title: title.trim(),
          description: description.trim(),
          duration: days,
          startDate: todayString(),
        }),
      });

      setPlan(data.plan);
      setStage("tracking");
      setMessage("Tạo kế hoạch và lưu dữ liệu thành công!");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tạo kế hoạch.",
      );
    } finally {
      setSaving(false);
    }
  }

  // Đánh dấu hoặc bỏ đánh dấu hoàn thành hôm nay
  async function toggleToday() {
    if (!plan || elapsedDays >= plan.duration || saving) return;

    const today = todayString();

    try {
      setSaving(true);
      setError("");
      setMessage("");

      if (todayCompleted) {
        await apiRequest(
          `/plans/${plan.planId}/logs/${today}`,
          { method: "DELETE" },
        );

        setPlan({
          ...plan,
          completedDates: plan.completedDates.filter(
            (date) => date !== today,
          ),
        });

        setMessage("Đã bỏ đánh dấu hoàn thành.");
      } else {
        await apiRequest(`/plans/${plan.planId}/logs`, {
          method: "POST",
          body: JSON.stringify({
            completedDate: today,
          }),
        });

        setPlan({
          ...plan,
          completedDates: [...plan.completedDates, today],
        });

        setMessage("Đã ghi nhận hoàn thành hôm nay!");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật tiến độ.",
      );
    } finally {
      setSaving(false);
    }
  }

  // Xóa kế hoạch trên backend
  async function deletePlan() {
    if (!plan || saving) return;

    if (!window.confirm("Bạn có chắc muốn xóa kế hoạch hiện tại?")) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      await apiRequest(`/plans/${plan.planId}`, {
        method: "DELETE",
      });

      setPlan(null);
      setTitle("");
      setDescription("");
      setSelectedType("balanced");
      setDuration("30");
      setStage("recommendations");
      setMessage("Đã xóa kế hoạch thành công.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể xóa kế hoạch.",
      );
    } finally {
      setSaving(false);
    }
  }

  const completedDates = plan
    ? [...plan.completedDates].sort((a, b) => b.localeCompare(a))
    : [];

  return (
    <div>
      <PageMeta
        title="Mục tiêu dinh dưỡng | Diet Control"
        description="Đề xuất, thiết lập và theo dõi kế hoạch sức khỏe."
      />

      <PageBreadcrumb pageTitle="Mục tiêu dinh dưỡng" />

      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
            Quản lý mục tiêu sức khỏe
          </h2>

          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            Thiết lập mục tiêu, xây dựng kế hoạch và theo dõi tiến độ
            thực hiện của bạn.
          </p>
        </div>

        {/* Thông báo lỗi và trạng thái */}
        {error && (
          <div className="rounded-lg bg-red-50 p-4 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-lg bg-green-50 p-4 text-sm text-green-700 dark:bg-green-500/10 dark:text-green-400">
            {message}
          </div>
        )}

        {/* Các bước */}
        <div className="grid grid-cols-3 gap-2">
          {[
            {
              id: "recommendations",
              label: "Đề xuất mục tiêu",
              number: "01",
            },
            {
              id: "setup",
              label: "Lập kế hoạch",
              number: "02",
            },
            {
              id: "tracking",
              label: "Theo dõi",
              number: "03",
            },
          ].map((item) => {
            const active = stage === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-lg border p-3 ${
                  active
                    ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10"
                    : "border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]"
                }`}
              >
                <p
                  className={`text-xs font-semibold ${
                    active ? "text-blue-600" : "text-gray-400"
                  }`}
                >
                  BƯỚC {item.number}
                </p>

                <p
                  className={`mt-1 text-xs font-medium sm:text-sm ${
                    active
                      ? "text-blue-700 dark:text-blue-300"
                      : "text-gray-500 dark:text-gray-400"
                  }`}
                >
                  {item.label}
                </p>
              </div>
            );
          })}
        </div>

        {loading ? (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-white/[0.03]">
            Đang tải dữ liệu...
          </div>
        ) : (
          <>
            {/* BƯỚC 1: ĐỀ XUẤT MỤC TIÊU */}
            {stage === "recommendations" && (
              <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] sm:p-7">
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                    Hệ thống gợi ý mục tiêu
                  </h3>

                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Chọn một mục tiêu phù hợp với mong muốn của bạn
                    hoặc tự thiết lập mục tiêu riêng.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {recommendations.map((item, index) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => chooseRecommendation(item.type)}
                      className="rounded-xl border border-gray-200 p-5 text-left transition hover:border-blue-500 hover:bg-blue-50 dark:border-gray-700 dark:hover:bg-blue-500/10"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex size-10 items-center justify-center rounded-lg bg-blue-50 text-sm font-bold text-blue-600 dark:bg-blue-500/10">
                          0{index + 1}
                        </span>

                        <span className="text-sm font-medium text-blue-600">
                          Chọn mục tiêu →
                        </span>
                      </div>

                      <h4 className="mt-4 font-semibold text-gray-800 dark:text-white">
                        {item.title}
                      </h4>

                      <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                        {item.description}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="mt-5 rounded-lg bg-gray-50 p-4 dark:bg-white/[0.05]">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Lưu ý: Đây là các gợi ý mẫu. Việc đề xuất cá nhân
                    hóa theo hồ sơ sức khỏe sẽ được kết nối ở bước
                    phát triển tiếp theo.
                  </p>
                </div>
              </div>
            )}

            {/* BƯỚC 2: THIẾT LẬP KẾ HOẠCH */}
            {stage === "setup" && (
              <form
                onSubmit={createPlan}
                className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] sm:p-7"
              >
                <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                  Thiết lập kế hoạch
                </h3>

                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Điều chỉnh mục tiêu và chọn thời gian thực hiện.
                </p>

                <div className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="goalType"
                      className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Loại mục tiêu
                    </label>

                    <select
                      id="goalType"
                      value={selectedType}
                      onChange={(event) =>
                        chooseRecommendation(event.target.value as GoalType)
                      }
                      className="h-12 w-full rounded-lg border border-gray-300 bg-white px-4 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                    >
                      {recommendations.map((item) => (
                        <option key={item.type} value={item.type}>
                          {item.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="goalTitle"
                      className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Tên mục tiêu
                    </label>

                    <input
                      id="goalTitle"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      required
                      placeholder="Nhập tên mục tiêu"
                      className="h-12 w-full rounded-lg border border-gray-300 bg-transparent px-4 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-700 dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="goalDescription"
                      className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Nội dung cụ thể
                    </label>

                    <textarea
                      id="goalDescription"
                      rows={3}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      required
                      placeholder="Mô tả điều bạn muốn thực hiện..."
                      className="w-full rounded-lg border border-gray-300 bg-transparent px-4 py-3 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-700 dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="goalDuration"
                      className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Thời gian thực hiện
                    </label>

                    <select
                      id="goalDuration"
                      value={duration}
                      onChange={(event) => setDuration(event.target.value)}
                      className="h-12 w-full rounded-lg border border-gray-300 bg-white px-4 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                    >
                      <option value="7">7 ngày</option>
                      <option value="14">14 ngày</option>
                      <option value="30">30 ngày</option>
                      <option value="60">60 ngày</option>
                      <option value="90">90 ngày</option>
                    </select>
                  </div>

                  <div className="rounded-lg bg-blue-50 p-4 dark:bg-blue-500/10">
                    <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">
                      Kế hoạch dự kiến
                    </p>

                    <p className="mt-1 text-sm text-blue-700 dark:text-blue-300">
                      {selectedRecommendation?.task}
                    </p>

                    <p className="mt-2 text-xs text-blue-600 dark:text-blue-400">
                      Thời gian theo dõi: {duration} ngày.
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setStage("recommendations");
                        setError("");
                        setMessage("");
                      }}
                      className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300"
                    >
                      Quay lại
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {saving ? "Đang lưu..." : "Tạo kế hoạch"}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* BƯỚC 3: THEO DÕI KẾ HOẠCH */}
            {stage === "tracking" && plan && (
              <div className="space-y-5">
                <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700 dark:bg-green-500/10 dark:text-green-400">
                        Đang theo dõi
                      </span>

                      <h3 className="mt-4 text-xl font-semibold text-gray-800 dark:text-white">
                        {plan.title}
                      </h3>

                      <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                        {plan.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-3">
                    <div className="rounded-lg bg-gray-50 p-4 dark:bg-white/[0.05]">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Thời hạn
                      </p>

                      <p className="mt-2 text-2xl font-semibold text-gray-800 dark:text-white">
                        {plan.duration}
                      </p>

                      <p className="text-xs text-gray-500">ngày</p>
                    </div>

                    <div className="rounded-lg bg-gray-50 p-4 dark:bg-white/[0.05]">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Đã hoàn thành
                      </p>

                      <p className="mt-2 text-2xl font-semibold text-green-600">
                        {completedCount}
                      </p>

                      <p className="text-xs text-gray-500">ngày</p>
                    </div>

                    <div className="col-span-2 rounded-lg bg-gray-50 p-4 dark:bg-white/[0.05] sm:col-span-1">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Tiến độ
                      </p>

                      <p className="mt-2 text-2xl font-semibold text-blue-600">
                        {progress}%
                      </p>

                      <p className="text-xs text-gray-500">hoàn thành</p>
                    </div>
                  </div>

                  <div className="mt-6">
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="font-medium text-gray-700 dark:text-gray-300">
                        Tiến độ thực hiện
                      </span>

                      <span className="font-semibold text-blue-600">
                        {completedCount}/{plan.duration} ngày
                      </span>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Nhiệm vụ hôm nay */}
                <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] sm:p-7">
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                    Nhiệm vụ hôm nay
                  </h3>

                  <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                    Ngày {currentDay} trong kế hoạch {plan.duration} ngày.
                  </p>

                  <div className="mt-5 rounded-lg bg-blue-50 p-4 dark:bg-blue-500/10">
                    <p className="font-medium text-blue-800 dark:text-blue-300">
                      {recommendations.find(
                        (item) => item.type === plan.type,
                      )?.task ?? "Thực hiện mục tiêu cá nhân."}
                    </p>

                    <button
                      type="button"
                      onClick={toggleToday}
                      disabled={elapsedDays >= plan.duration || saving}
                      className={`mt-4 rounded-lg px-5 py-3 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                        todayCompleted
                          ? "bg-green-600 hover:bg-green-700"
                          : "bg-blue-600 hover:bg-blue-700"
                      }`}
                    >
                      {saving
                        ? "Đang cập nhật..."
                        : todayCompleted
                          ? "Đã hoàn thành hôm nay ✓"
                          : "Đánh dấu hoàn thành"}
                    </button>
                  </div>
                </div>

                {/* Lịch sử hoàn thành */}
                <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] sm:p-7">
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                    Lịch sử hoàn thành
                  </h3>

                  {completedDates.length === 0 ? (
                    <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
                      Bạn chưa đánh dấu hoàn thành ngày nào.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {completedDates.map((date) => (
                        <div
                          key={date}
                          className="flex items-center justify-between rounded-lg bg-gray-50 p-3 dark:bg-white/[0.05]"
                        >
                          <span className="text-sm text-gray-700 dark:text-gray-300">
                            {formatDate(date)}
                          </span>

                          <span className="text-sm font-medium text-green-600">
                            Hoàn thành ✓
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={deletePlan}
                  disabled={saving}
                  className="rounded-lg border border-red-200 px-5 py-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900"
                >
                  {saving ? "Đang xử lý..." : "Xóa kế hoạch"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
