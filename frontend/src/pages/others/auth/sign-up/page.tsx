
import { PageMeta } from "@/components/shared/page-meta";
import SignUp from "./index";

export default function SignUpPage() {
  return (
    <>
      <PageMeta
        title="Đăng ký | Diet Control"
        description="Tạo tài khoản Diet Control để theo dõi chế độ ăn và quản lý dinh dưỡng."
      />
      <SignUp />
    </>
  );
}
