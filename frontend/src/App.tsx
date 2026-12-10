import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";

import AppLayout from "@/components/layout/app-layout";
import CalendarPage from "@/pages/main/calendar";
import EcommercePage from "@/pages/main/dashboard/ecommerce";
import FormElementsPage from "@/pages/main/forms/form-elements";
import { BlankPage, Error404Page } from "@/pages/main/pages";
import ProfilePage from "@/pages/main/profile";
import BasicTablesPage from "@/pages/main/tables/basic-tables";
import FoodsPage from "@/pages/main/foods";
import ReportsPage from "@/pages/main/reports";
import NotificationsPage from "@/pages/main/notifications";
import MealRecommendationsPage from "@/pages/main/meal-recommendations";

import { AuthLayout, SignInPage, SignUpPage } from "@/pages/others/auth";
import Avatars from "@/pages/others/ui-elements/avatars";
import Badges from "@/pages/others/ui-elements/badges";
import Buttons from "@/pages/others/ui-elements/buttons";
import Images from "@/pages/others/ui-elements/images";
import Videos from "@/pages/others/ui-elements/videos";

import "flatpickr/dist/flatpickr.css";

function ProtectedRoute({ children }: { children: ReactNode }) {
  const token =
    localStorage.getItem("token") ||
    sessionStorage.getItem("token");

  if (!token) {
    return <Navigate to="/signin" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<EcommercePage />} />

        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/blank" element={<BlankPage />} />

        <Route path="/form-elements" element={<FormElementsPage />} />

        {/* Thực phẩm */}
        <Route path="/basic-tables" element={<BasicTablesPage />} />
        <Route path="/foods" element={<FoodsPage />} />

        <Route
          path="/meal-recommendations"
          element={<MealRecommendationsPage />}
        />

        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />

        <Route path="/alerts" element={<Navigate to="/notifications" replace />} />
        <Route path="/avatars" element={<Avatars />} />
        <Route path="/badge" element={<Badges />} />
        <Route path="/buttons" element={<Buttons />} />
        <Route path="/images" element={<Images />} />
        <Route path="/videos" element={<Videos />} />

      </Route>

      <Route element={<AuthLayout />}>
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/signup" element={<SignUpPage />} />
      </Route>

      <Route path="/error-404" element={<Error404Page />} />
      <Route path="*" element={<Error404Page />} />
    </Routes>
  );
}
