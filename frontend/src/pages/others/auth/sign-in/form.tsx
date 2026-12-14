
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { EyeCloseIcon, EyeIcon } from "@/icons";
import { apiRequest } from "@/services/api";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";
import { clearApiCache } from "@/services/api";
import { signInSchema, type SignInFormData } from "./schema";

interface LoginResponse {
  message: string;
  token: string;
  tokenType: string;
  expiresIn: number;
  user: {
    userId: string | number;
    email: string;
    role: string;
  };
}

export default function SignInFormFields() {
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Chỉ cho phép quay lại trang nội bộ của ứng dụng
  const nextParam = searchParams.get("next") || "";
  const nextPath = /^\/(?!\/)/.test(nextParam) && !nextParam.startsWith("/signin") ? nextParam : "/";

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<SignInFormData>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: "",
      password: "",
      keepLoggedIn: true,
    },
    mode: "onTouched",
  });

  const handleFormSubmit = async (data: SignInFormData) => {
    setSubmitError("");

    try {
      const result = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: data.email.trim().toLowerCase(),
          password: data.password,
          remember: Boolean(data.keepLoggedIn),
        }),
      });

      if (!result?.token || !result?.user) {
        throw new Error("Dữ liệu đăng nhập từ máy chủ không hợp lệ.");
      }

      localStorage.removeItem("token");
      localStorage.removeItem("user");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");

      const storage = data.keepLoggedIn
        ? localStorage
        : sessionStorage;

      storage.setItem("token", result.token);
      storage.setItem("user", JSON.stringify(result.user));

      clearApiCache();
      void navigate(nextPath, { replace: true });
    } catch (error) {
      console.error("Login error:", error);

      setSubmitError(
        error instanceof Error
          ? error.message
          : "Đăng nhập thất bại. Vui lòng thử lại.",
      );
    }
  };

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      className="space-y-5"
      noValidate
    >
      <Field data-invalid={Boolean(errors.email)}>
        <FieldLabel className="mb-1.5 block">
          Địa chỉ email <span className="text-red-500">*</span>
        </FieldLabel>

        <Input
          {...register("email")}
          type="email"
          placeholder="Nhập email của bạn"
          autoComplete="email"
          aria-invalid={errors.email ? "true" : undefined}
        />

        <FieldError errors={[errors.email]} />
      </Field>

      <Field data-invalid={Boolean(errors.password)}>
        <FieldLabel className="mb-1.5 block">
          Mật khẩu <span className="text-red-500">*</span>
        </FieldLabel>

        <InputGroup>
          <InputGroupInput
            {...register("password")}
            type={showPassword ? "text" : "password"}
            placeholder="Nhập mật khẩu"
            autoComplete="current-password"
            aria-invalid={errors.password ? "true" : undefined}
          />

          <InputGroupAddon align="inline-end">
            <InputGroupButton
              type="button"
              size="icon-xs"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="text-gray-500 dark:text-gray-400"
            >
              {showPassword ? (
                <EyeIcon className="text-current" />
              ) : (
                <EyeCloseIcon className="text-current" />
              )}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>

        <FieldError errors={[errors.password]} />
      </Field>

      <div className="flex items-center justify-between">
        <Field orientation="horizontal" className="w-auto items-center gap-3">
          <Controller
            control={control}
            name="keepLoggedIn"
            render={({ field }) => (
              <Checkbox
                id="keep-logged-in"
                checked={field.value}
                onCheckedChange={(checked) =>
                  field.onChange(Boolean(checked))
                }
              />
            )}
          />

          <FieldLabel
            htmlFor="keep-logged-in"
            className="text-theme-sm block cursor-pointer font-normal text-gray-700 dark:text-gray-400"
          >
            Ghi nhớ đăng nhập
          </FieldLabel>
        </Field>

        <Link
          to="/reset-password"
          className="text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400"
        >
          Quên mật khẩu?
        </Link>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400"
        >
          {submitError}
        </div>
      )}

      <Button
        className="w-full"
        size="lg"
        type="submit"
        disabled={isSubmitting}
      >
        {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
      </Button>
    </form>
  );
}
