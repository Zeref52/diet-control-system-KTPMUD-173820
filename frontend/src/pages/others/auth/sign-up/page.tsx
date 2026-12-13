
import { PageMeta } from "@/components/shared/page-meta";
import SignUp from "./index";

export default function SignUpPage() {
  return (
    <>
      <PageMeta
        title="Đăng ký | DietCare"
        description="Tạo tài khoản DietCare để theo dõi chế độ ăn và quản lý dinh dưỡng."
      />
      <SignUp />
    </>
  );
}
