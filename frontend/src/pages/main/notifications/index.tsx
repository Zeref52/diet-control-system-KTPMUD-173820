import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/services/api";
import { PageMeta } from "@/components/shared/page-meta";

interface Alert {
  alertId: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface AlertsResponse {
  alerts: Alert[];
  unreadCount: number;
}

export default function NotificationsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  const loadAlerts = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const data = await apiRequest<AlertsResponse>("/alerts");
      setAlerts(data.alerts || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tải cảnh báo",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  async function markAsRead(alertId: string) {
    try {
      setUpdatingId(alertId);
      setError("");

      await apiRequest(`/alerts/${alertId}/read`, {
        method: "PUT",
      });

      setAlerts((previous) =>
        previous.map((alert) =>
          alert.alertId === alertId
            ? { ...alert, isRead: true }
            : alert,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể cập nhật cảnh báo",
      );
    } finally {
      setUpdatingId("");
    }
  }

  const unreadCount = alerts.filter((alert) => !alert.isRead).length;

  function getAlertLabel(type: string) {
    const labels: Record<string, string> = {
      over_calories: "Vượt lượng calo",
      over_carbs: "Vượt lượng carbohydrate",
      over_sugar: "Vượt lượng đường",
      over_sodium: "Vượt lượng natri",
      missed_meal: "Nhắc nhở bữa ăn",
    };

    return labels[type] || "Cảnh báo dinh dưỡng";
  }

  return (
    <div className="space-y-6">
      <PageMeta title="Cảnh báo dinh dưỡng | DietCare" description="Cảnh báo khi vượt chỉ tiêu" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">
            Cảnh báo dinh dưỡng
          </h1>
          <p className="mt-1 text-gray-500 dark:text-gray-400">
            Theo dõi các cảnh báo liên quan đến chế độ ăn uống của bạn.
          </p>
        </div>

        <button
          onClick={loadAlerts}
          disabled={loading}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          Làm mới
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Tổng số cảnh báo
          </p>
          <p className="mt-2 text-2xl font-semibold text-gray-800 dark:text-white">
            {alerts.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Chưa đọc
          </p>
          <p className="mt-2 text-2xl font-semibold text-orange-500">
            {unreadCount}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500 dark:border-gray-800 dark:bg-gray-900">
          Đang tải cảnh báo...
        </div>
      ) : alerts.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-900">
          <p className="font-medium text-gray-800 dark:text-white">
            Hiện chưa có cảnh báo nào
          </p>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            Các cảnh báo dinh dưỡng sẽ xuất hiện tại đây khi hệ thống ghi nhận
            điều kiện cần chú ý.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <div
              key={alert.alertId}
              className={`rounded-xl border bg-white p-5 dark:bg-gray-900 ${
                alert.isRead
                  ? "border-gray-200 dark:border-gray-800"
                  : "border-orange-300 dark:border-orange-800"
              }`}
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-medium text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">
                      {getAlertLabel(alert.type)}
                    </span>

                    {!alert.isRead && (
                      <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                        Chưa đọc
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 font-semibold text-gray-800 dark:text-white">
                    {alert.title}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-300">
                    {alert.message}
                  </p>

                  <p className="mt-3 text-xs text-gray-400">
                    {new Date(alert.createdAt).toLocaleString("vi-VN")}
                  </p>
                </div>

                {!alert.isRead && (
                  <button
                    onClick={() => markAsRead(alert.alertId)}
                    disabled={updatingId === alert.alertId}
                    className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {updatingId === alert.alertId
                      ? "Đang cập nhật..."
                      : "Đánh dấu đã đọc"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
