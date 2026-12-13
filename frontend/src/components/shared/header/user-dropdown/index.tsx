
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { useChangeLocale, useLocale, useTranslations } from "@/i18n";
import {
  ChevronDownIcon,
  GearIcon,
  LogOutIcon,
  UserCircleIcon,
} from "@/icons";
import { cn } from "@/utils";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";

function getCurrentUser() {
  const savedUser =
    localStorage.getItem("user") ||
    sessionStorage.getItem("user");

  if (!savedUser) return null;

  try {
    return JSON.parse(savedUser) as {
      userId: number;
      email: string;
      role: string;
    };
  } catch {
    return null;
  }
}

export default function UserDropdown() {
  const t = useTranslations("userDropdown");
  const locale = useLocale();
  const navigate = useNavigate();
  const changeLocale = useChangeLocale();

  const [isOpen, setIsOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(
    () => localStorage.getItem("profileAvatar") || "/images/user/default-avatar.svg",
  );

  const currentUser = getCurrentUser();

  useEffect(() => {
    const syncAvatar = () => {
      setAvatarUrl(
        localStorage.getItem("profileAvatar") || "/images/user/default-avatar.svg",
      );
    };

    window.addEventListener("profile-avatar-updated", syncAvatar);
    window.addEventListener("storage", syncAvatar);

    return () => {
      window.removeEventListener("profile-avatar-updated", syncAvatar);
      window.removeEventListener("storage", syncAvatar);
    };
  }, []);

  // Ứng dụng chỉ dùng tiếng Việt
  useEffect(() => {
    if (locale !== "vi") changeLocale("vi");
  }, [locale, changeLocale]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");

    navigate("/signin");
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger className="dropdown-toggle flex items-center text-gray-700 dark:text-gray-400">
        <span className="me-3 h-11 w-11 overflow-hidden rounded-lg">
          <img
            src={avatarUrl}
            alt="Ảnh đại diện"
            className="size-11 object-cover"
          />
        </span>

        <span className="me-1 block max-w-40 truncate text-sm font-medium">
          {currentUser?.email || "Người dùng"}
        </span>

        <ChevronDownIcon
          className={cn(
            "size-5 text-gray-500 duration-200 dark:text-gray-400",
            isOpen ? "rotate-180" : "rotate-0",
          )}
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={12} className="w-65 p-3">
        <div className="px-3 py-2">
          <span className="block text-sm font-medium text-gray-700 dark:text-gray-400">
            Tài khoản của tôi
          </span>

          <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
            {currentUser?.email || "Chưa đăng nhập"}
          </span>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem render={<Link to="/profile" />}>
          <UserCircleIcon className="size-6" />
          {t("editProfile")}
        </DropdownMenuItem>

        <DropdownMenuItem render={<Link to="/plan" />}>
          <GearIcon className="size-6" />
          Kế hoạch &amp; BMI
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          onClick={handleLogout}
        >
          <LogOutIcon />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
