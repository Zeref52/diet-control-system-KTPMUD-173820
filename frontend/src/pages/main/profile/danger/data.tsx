import { LogOutIcon, TrashBinIcon } from "@/icons";
import type { DangerActionItem } from "./types";

export const defaultDangerActions: DangerActionItem[] = [
  {
    id: "logout-all",
    title: "Đăng xuất khỏi tất cả thiết bị",
    description: "Đăng xuất khỏi tất cả phiên đăng nhập đang hoạt động.",
    buttonText: "Đăng xuất",
    variant: "outline",
    icon: <LogOutIcon className="size-5 rtl:rotate-180" />,
  },
  {
    id: "delete-account",
    title: "Xóa tài khoản",
    description: "Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu của bạn.",
    buttonText: "Xóa tài khoản",
    variant: "danger-outline",
    icon: <TrashBinIcon className="size-5" />,
  },
];