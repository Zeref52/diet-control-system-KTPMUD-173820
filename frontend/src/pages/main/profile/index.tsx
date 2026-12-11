
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { apiRequest } from "@/services/api";
import type { ChangePasswordFormData } from "./security/types";
import AddressSection from "./address";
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

  // Xóa tài khoản
  const handleDeleteAccount = async () => {
    const password = window.prompt(
      "Nhập mật khẩu hiện tại để xác nhận xóa tài khoản:",
    );

    if (password === null) return;

    if (!password.trim()) {
      alert("Bạn chưa nhập mật khẩu.");
      return;
    }

    try {
      await apiRequest("/auth/delete-account", {
        method: "DELETE",
        body: JSON.stringify({ password }),
      });

      alert("Tài khoản đã được xóa.");
      clearLoginSession();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Không thể xóa tài khoản.",
      );
    }
  };

  return (
    <div>
      <PageMeta
        title="React.js Profile Dashboard | Diet Control - React.js Admin Dashboard Template"
        description="This is React.js Profile Dashboard page for Diet Control - React.js Tailwind CSS Admin Dashboard Template"
      />

      <PageBreadcrumb pageTitle="Tài khoản" />

      <div className="rounded-2xl border border-gray-200 bg-white p-5 lg:p-6 dark:border-gray-800 dark:bg-white/3">
        <h3 className="mb-5 text-lg font-semibold text-gray-800 lg:mb-7 dark:text-white/90">
          Profile
        </h3>

        <div className="space-y-6">
          <PersonalInformationSection />
          <AddressSection />

          <SecuritySection
            onPasswordChange={handlePasswordChange}
          />

          <DangerZone
            onLogout={handleLogoutAll}
            onDelete={handleDeleteAccount}
          />
        </div>
      </div>
    </div>
  );
}
