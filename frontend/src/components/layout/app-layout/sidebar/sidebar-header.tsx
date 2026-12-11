
import { SidebarHeader } from "@/components/ui/sidebar";
import { cn } from "@/utils";
import { Link } from "react-router";

interface AppSidebarHeaderProps {
  showContent: boolean;
}

export default function AppSidebarHeader({
  showContent,
}: AppSidebarHeaderProps) {
  return (
    <SidebarHeader className="px-5 pt-5 pb-8">
      <Link
        to="/"
        className={cn(
          "flex items-center gap-2",
          !showContent ? "justify-center" : "justify-start",
        )}
      >
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">
          D
        </div>

        {showContent && (
          <span className="text-xl font-bold text-gray-900 dark:text-white">
            Diet Control
          </span>
        )}
      </Link>
    </SidebarHeader>
  );
}
