
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { apiRequest } from "@/services/api";
import { useState } from "react";
import type { ChangePasswordFormData } from "./security/types";
import DangerZone from "./danger";
import PersonalInformationSection from "./personal-information";
import SecuritySection from "./security";

function clearLoginSession() {
  localStorage.removeItem("token");
  sessionStorage.removeItem("token");
  window.location.reload();
}

export default function ProfilePage() {
  // Đổi mật khẩu
  const handlePasswordChange = async (data: ChangePasswordFormData) => {
    await apiRequest("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(data),
    });

    alert("Đổi mật khẩu thành công. Vui lòng đăng nhập lại.");
    clearLoginSession();
  };

  // Đăng xuất tất cả thiết bị
  const handleLogoutAll = async () => {
    try {
      await apiRequest("/auth/logout-all", {
        method: "POST",
      });

      alert("Đã đăng xuất tất cả thiết bị.");
      clearLoginSession();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Không thể đăng xuất tất cả thiết bị.",
      );
    }
  };

  // Xóa tài khoản: hộp xác nhận có ô mật khẩu ẩn ký tự
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const handleDeleteAccount = () => {
    setDeletePassword("");
    setDeleteError("");
    setDeleteOpen(true);
  };

  const confirmDeleteAccount = async () => {
    if (!deletePassword.trim()) {
      setDeleteError("Bạn chưa nhập mật khẩu.");
      return;
    }
    setDeleting(true);
    setDeleteError("");
    try {
      await apiRequest("/auth/delete-account", {
        method: "DELETE",
        body: JSON.stringify({ password: deletePassword }),
      });
      setDeleteOpen(false);
      alert("Tài khoản đã được xóa.");
      clearLoginSession();
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Không thể xóa tài khoản.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageMeta
        title="Tài khoản | DietCare"
        description="Thông tin cá nhân, bảo mật và tài khoản"
      />

      <PageBreadcrumb pageTitle="Tài khoản" />

      <div className="rounded-2xl border border-gray-200 bg-white p-5 lg:p-6 dark:border-gray-800 dark:bg-white/3">
        <h3 className="mb-5 text-lg font-semibold text-gray-800 lg:mb-7 dark:text-white/90">
          Hồ sơ tài khoản
        </h3>

        <div className="space-y-6">
          <PersonalInformationSection />

          <SecuritySection
            onPasswordChange={handlePasswordChange}
          />

          <DangerZone
            onLogout={handleLogoutAll}
            onDelete={handleDeleteAccount}
          />
        </div>
      </div>
      {deleteOpen && (
        <div
          className="fixed inset-0 z-99999 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void confirmDeleteAccount();
            }}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl dark:bg-gray-900"
          >
            <h4 id="delete-account-title" className="text-lg font-semibold text-gray-900 dark:text-white">
              Xóa tài khoản
            </h4>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Toàn bộ hồ sơ, kế hoạch và nhật ký ăn sẽ bị xóa vĩnh viễn, không khôi phục được.
              Nhập mật khẩu hiện tại để xác nhận.
            </p>
            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Mật khẩu hiện tại"
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-800 outline-none focus:border-red-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            />
            {deleteError && <p className="text-sm text-red-600">{deleteError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 dark:border-gray-700 dark:text-gray-200"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={deleting}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? "Đang xóa..." : "Xóa vĩnh viễn"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
