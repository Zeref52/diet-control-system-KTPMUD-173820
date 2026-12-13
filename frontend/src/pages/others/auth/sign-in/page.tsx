
import { PageMeta } from "@/components/shared/page-meta";
import SignIn from "./index";

export default function SignInPage() {
  return (
    <>
      <PageMeta
        title="Đăng nhập | DietCare"
        description="Đăng nhập vào hệ thống quản lý chế độ ăn và dinh dưỡng DietCare"
      />
      <SignIn />
    </>
  );
}
