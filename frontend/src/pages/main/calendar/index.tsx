import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import Calendar from "./calendar";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/palette.css";
import "@fullcalendar/react/themes/classic/theme.css";

export default function CalendarPage() {
  return (
    <div>
      <PageMeta
        title="Lịch theo dõi | DietCare"
        description="Lịch các bữa ăn đã ghi theo ngày, tuần, tháng"
      />
      <PageBreadcrumb pageTitle="Lịch theo dõi" />
      <Calendar />
    </div>
  );
}
