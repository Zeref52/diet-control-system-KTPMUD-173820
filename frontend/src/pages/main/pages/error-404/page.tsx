import { PageMeta } from "@/components/shared/page-meta";
import Error404 from "./index";

export default function Error404Page() {
  return (
    <div>
      <PageMeta
        title="Không tìm thấy trang | DietCare"
        description="Trang bạn tìm không tồn tại"
      />
      <Error404 />
    </div>
  );
}
