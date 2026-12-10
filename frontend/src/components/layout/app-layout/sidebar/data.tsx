import {
  BoxIcon,
  CalendarIcon,
  LayoutGridIcon,
  ListIcon,
  PieChartIcon,
  PluginIcon,
  TableIcon,
  UserCircleIcon,
} from "@/icons";
import type { NavItem } from "./types";

export const navItems: NavItem[] = [
  // Tổng quan
  {
    icon: <LayoutGridIcon className="size-6" />,
    key: "dashboard",
    subItems: [{ key: "ecommerceHome", path: "/" }],
  },

  // Lịch sử ăn uống
  {
    icon: <CalendarIcon className="size-6" />,
    key: "calendar",
    path: "/calendar",
  },

  // Hôm nay ăn gì?
  {
    icon: <ListIcon className="size-6" />,
    key: "mealRecommendations",
    path: "/meal-recommendations",
  },

  // Hồ sơ cá nhân
  {
    icon: <UserCircleIcon className="size-6" />,
    key: "userProfile",
    path: "/profile",
  },

  // Mục tiêu dinh dưỡng
  {
    key: "forms",
    icon: <ListIcon className="size-6" />,
    subItems: [
      { key: "formElements", path: "/form-elements", pro: false },
    ],
  },

  // Thực phẩm
  {
    key: "tables",
    icon: <TableIcon className="size-6" />,
    subItems: [
      { key: "basicTables", path: "/basic-tables", pro: false },
      { key: "foodList", path: "/foods", pro: false },
    ],
  },
];

export const othersItems: NavItem[] = [
  // Thống kê và báo cáo
  {
    icon: <PieChartIcon className="size-6" />,
    key: "nutritionReports",
    path: "/reports",
  },

  // Cảnh báo và thông báo dinh dưỡng
  {
    icon: <BoxIcon className="size-6" />,
    key: "uiElements",
    subItems: [
      { key: "nutritionAlerts", path: "/notifications" },
    ],
  },

  // Tài khoản
  {
    icon: <PluginIcon className="size-6" />,
    key: "authentication",
    subItems: [
      { key: "signIn", path: "/signin", pro: false },
      { key: "signUp", path: "/signup", pro: false },
    ],
  },
];

export const supportItems: NavItem[] = [];