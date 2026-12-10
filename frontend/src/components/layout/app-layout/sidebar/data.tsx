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
  { icon: <LayoutGridIcon className="size-6" />, key: "home", path: "/" },
  { icon: <TableIcon className="size-6" />, key: "diary", path: "/diary" },
  { icon: <UserCircleIcon className="size-6" />, key: "myPlan", path: "/plan" },
  { icon: <ListIcon className="size-6" />, key: "mealRecommendations", path: "/meal-recommendations" },
  { icon: <CalendarIcon className="size-6" />, key: "calendar", path: "/calendar" },
  { icon: <BoxIcon className="size-6" />, key: "foodList", path: "/foods" },
];

export const othersItems: NavItem[] = [
  { icon: <PieChartIcon className="size-6" />, key: "nutritionReports", path: "/reports" },
  { icon: <PluginIcon className="size-6" />, key: "nutritionAlerts", path: "/notifications" },
  { icon: <ListIcon className="size-6" />, key: "habits", path: "/habits" },
  { icon: <UserCircleIcon className="size-6" />, key: "userProfile", path: "/profile" },
];

export const supportItems: NavItem[] = [];
