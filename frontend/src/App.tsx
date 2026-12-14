import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { ServerStatus } from "@/components/shared/server-status";
import AppLayout from "@/components/layout/app-layout";
import HomePage from "@/pages/main/home";
import { Error404Page } from "@/pages/main/pages";
import { AuthLayout, SignInPage, SignUpPage } from "@/pages/others/auth";
import "flatpickr/dist/flatpickr.css";

const CalendarPage = lazy(() => import("@/pages/main/calendar"));
const DiaryPage = lazy(() => import("@/pages/main/diary"));
const PlanPage = lazy(() => import("@/pages/main/plan"));
const StartPage = lazy(() => import("@/pages/main/start"));
const FormElementsPage = lazy(() => import("@/pages/main/forms/form-elements"));
const ProfilePage = lazy(() => import("@/pages/main/profile"));
const FoodsPage = lazy(() => import("@/pages/main/foods"));
const ReportsPage = lazy(() => import("@/pages/main/reports"));
const NotificationsPage = lazy(() => import("@/pages/main/notifications"));
const MealRecommendationsPage = lazy(() => import("@/pages/main/meal-recommendations"));

function ProtectedRoute({ children }: { children: ReactNode }) {
  const location = useLocation();
  const token =
    localStorage.getItem("token") ||
    sessionStorage.getItem("token");

  if (!token) {
    // Đăng nhập xong sẽ quay lại đúng trang đang mở (vd. link gửi qua Zalo)
    const next = location.pathname + location.search;
    const query = next && next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
    return <Navigate to={`/signin${query}`} replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Đang tải...</div>}>
    <ServerStatus />
    <Routes>
      {/* Thiết lập lần đầu theo từng bước (không có menu bên) */}
      <Route
        path="/start"
        element={
          <ProtectedRoute>
            <StartPage />
          </ProtectedRoute>
        }
      />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<HomePage />} />
        <Route path="/diary" element={<DiaryPage />} />
        <Route path="/plan" element={<PlanPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/meal-recommendations" element={<MealRecommendationsPage />} />
        <Route path="/foods" element={<FoodsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/habits" element={<FormElementsPage />} />

        {/* Đường dẫn cũ */}
        <Route path="/basic-tables" element={<Navigate to="/diary" replace />} />
        <Route path="/form-elements" element={<Navigate to="/habits" replace />} />
        <Route path="/alerts" element={<Navigate to="/notifications" replace />} />
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/signup" element={<SignUpPage />} />
      </Route>

      <Route path="/error-404" element={<Error404Page />} />
      <Route path="*" element={<Error404Page />} />
    </Routes>
    </Suspense>
  );
}
