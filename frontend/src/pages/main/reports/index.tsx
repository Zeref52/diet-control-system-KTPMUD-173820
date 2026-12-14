
import { useCallback, useEffect, useState } from "react";
import Chart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import { apiDownload, apiRequest } from "@/services/api";
import { PageMeta } from "@/components/shared/page-meta";

type Period = "day" | "week" | "month";

interface Nutrition {
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
}

interface ReportData {
  totalMeals: number;
  nutrition: Nutrition;
  goals: Nutrition | null;
}

interface ReportResponse {
  reportId: string;
  reportUrl: string;
  startDate: string;
  endDate: string;
  data: ReportData;
}

const emptyNutrition: Nutrition = {
  calories: 0,
  carbs: 0,
  protein: 0,
  fat: 0,
};

function toDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getDateRange(period: Period) {
  const today = new Date();

  const start = new Date(today);
  const end = new Date(today);

  if (period === "week") {
    const day = today.getDay();
    const daysFromMonday = (day + 6) % 7;

    start.setDate(today.getDate() - daysFromMonday);
    end.setDate(start.getDate() + 6);
  } else if (period === "month") {
    start.setDate(1);
    end.setMonth(today.getMonth() + 1, 0);
  }

  return {
    startDate: toDateString(start),
    endDate: toDateString(end),
  };
}

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString("vi-VN", {
    maximumFractionDigits: 1,
  });
}

function StatCard({
  title,
  value,
  unit,
  target,
}: {
  title: string;
  value: number;
  unit: string;
  target?: number;
}) {
  const progress =
    target && target > 0
      ? Math.min((value / target) * 100, 100)
      : 0;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {title}
      </p>

      <div className="mt-3 flex items-end gap-2">
        <span className="text-2xl font-bold text-gray-800 dark:text-white">
          {formatNumber(value)}
        </span>
        <span className="mb-1 text-sm text-gray-500">{unit}</span>
      </div>

      {target !== undefined && target > 0 && (
        <>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div
              className="h-full rounded-full bg-brand-500"
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className="mt-2 text-xs text-gray-500">
            {progress.toFixed(1)}% mục tiêu
          </p>
        </>
      )}

      {(!target || target <= 0) && (
        <p className="mt-4 text-xs text-gray-400">
          Chưa có mục tiêu để so sánh
        </p>
      )}
    </div>
  );
}

function formatVnDate(value: string) {
  const [y, m, d] = String(value).slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : value;
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<Period>("day");
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const range = getDateRange(period);

      const result = await apiRequest<ReportResponse>(
        "/reports/generate",
        {
          method: "POST",
          body: JSON.stringify(range),
        },
      );

      setReport(result);
    } catch (err) {
      setReport(null);
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải báo cáo.",
      );
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  async function exportPdf() {
    if (!report) return;
    setExporting(true);
    setError("");
    try {
      const name = `BaoCao_DietCare_${report.startDate}_${report.endDate}.pdf`;
      await apiDownload(`/reports/${report.reportId}/pdf`, name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không xuất được PDF.");
    } finally {
      setExporting(false);
    }
  }

  const nutrition = report?.data?.nutrition ?? emptyNutrition;
  const goals = report?.data?.goals;

  const chartOptions: ApexOptions = {
    chart: {
      type: "bar",
      toolbar: { show: false },
      fontFamily: "inherit",
    },
    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth: "45%",
        borderRadius: 5,
      },
    },
    dataLabels: { enabled: false },
    xaxis: {
      categories: ["Calo", "Tinh bột", "Đạm", "Chất béo"],
    },
    yaxis: {
      labels: {
        formatter: (value) => formatNumber(value),
      },
    },
    tooltip: { enabled: true },
    legend: { show: false },
    colors: ["#465FFF"],
    grid: {
      borderColor: "#E5E7EB",
      strokeDashArray: 4,
    },
  };

  const chartSeries = [
    {
      name: "Thực tế",
      data: [
        nutrition.calories,
        nutrition.carbs,
        nutrition.protein,
        nutrition.fat,
      ],
    },
  ];

  const periodOptions: { value: Period; label: string }[] = [
    { value: "day", label: "Hôm nay" },
    { value: "week", label: "Tuần này" },
    { value: "month", label: "Tháng này" },
  ];

  return (
    <div className="space-y-6">
      <PageMeta title="Báo cáo dinh dưỡng | DietCare" description="Tổng hợp dinh dưỡng theo ngày, tuần, tháng" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
            Báo cáo dinh dưỡng
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Tổng hợp dữ liệu từ các bữa ăn đã ghi nhận
          </p>
        </div>

        <button
          onClick={() => void exportPdf()}
          disabled={!report || loading || exporting}
          className="rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {exporting ? "Đang tạo PDF..." : "Xuất PDF"}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {periodOptions.map((item) => (
          <button
            key={item.value}
            onClick={() => setPeriod(item.value)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              period === item.value
                ? "bg-brand-500 text-white"
                : "border border-gray-200 bg-white text-gray-600 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300"
            }`}
          >
            {item.label}
          </button>
        ))}

        <button
          onClick={() => void loadReport()}
          disabled={loading}
          className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 disabled:opacity-50 dark:border-gray-800 dark:text-gray-300"
        >
          Làm mới
        </button>
      </div>

      {loading && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500 dark:border-gray-800 dark:bg-white/[0.03]">
          Đang tải báo cáo...
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-900 dark:bg-red-900/10">
          {error}
        </div>
      )}

      {!loading && !error && report && (
        <>
          <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-500 dark:border-gray-800 dark:bg-white/[0.03]">
            Khoảng thời gian:{" "}
            <strong className="text-gray-800 dark:text-white">
              {formatVnDate(report.startDate)} đến {formatVnDate(report.endDate)}
            </strong>
            <span className="ml-4">
              Số bữa ăn:{" "}
              <strong className="text-gray-800 dark:text-white">
                {report.data.totalMeals}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Calo" value={nutrition.calories} unit="kcal" target={goals?.calories} />
            <StatCard title="Tinh bột" value={nutrition.carbs} unit="g" target={goals?.carbs} />
            <StatCard title="Đạm" value={nutrition.protein} unit="g" target={goals?.protein} />
            <StatCard title="Chất béo" value={nutrition.fat} unit="g" target={goals?.fat} />
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
            <h2 className="mb-1 text-lg font-semibold text-gray-800 dark:text-white">
              Tổng quan dinh dưỡng
            </h2>
            <p className="mb-5 text-sm text-gray-500">
              Tổng lượng dinh dưỡng trong khoảng thời gian đã chọn
            </p>

            <Chart
              options={chartOptions}
              series={chartSeries}
              type="bar"
              height={320}
            />
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
              Thông tin báo cáo
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              Mã báo cáo: {report.reportId}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Báo cáo được tạo và lưu trong hệ thống.
            </p>
          </div>
        </>
      )}

      {!loading && !error && !report && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500 dark:border-gray-800 dark:bg-white/[0.03]">
          Chưa có dữ liệu báo cáo.
        </div>
      )}
    </div>
  );
}
