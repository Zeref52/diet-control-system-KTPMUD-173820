
"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { changePasswordSchema } from "./schema";
import type { ChangePasswordFormData, ChangePasswordModalProps } from "./types";

export default function ChangePasswordModal({
  isOpen,
  onOpenChange,
  onSubmitSuccess,
}: ChangePasswordModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
    mode: "onTouched",
  });

  useEffect(() => {
    if (isOpen) {
      reset({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    }
  }, [isOpen, reset]);

  const onSubmit = async (data: ChangePasswordFormData) => {
    try {
      if (!onSubmitSuccess) {
        throw new Error("Chức năng đổi mật khẩu chưa được kết nối.");
      }

      await onSubmitSuccess(data);
      reset();
      onOpenChange(false);
    } catch (error) {
      setError("root.server", {
        type: "server",
        message:
          error instanceof Error
            ? error.message
            : "Đổi mật khẩu thất bại. Vui lòng thử lại.",
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl p-6 sm:max-w-146 sm:p-10">
        <DialogHeader className="gap-2 pe-14 text-start">
          <DialogTitle className="text-xl font-semibold text-gray-800 sm:text-2xl dark:text-white/90">
            Đổi mật khẩu
          </DialogTitle>
          <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">
            Dùng mật khẩu mạnh, ít nhất 8 ký tự, để bảo vệ tài khoản
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-5"
          noValidate
        >
          <Field
            data-invalid={Boolean(errors.currentPassword)}
            className="gap-1.5"
          >
            <FieldLabel>Mật khẩu hiện tại</FieldLabel>
            <Input
              type="password"
              {...register("currentPassword")}
              placeholder="Nhập mật khẩu hiện tại"
              aria-invalid={errors.currentPassword ? "true" : undefined}
            />
            <FieldError errors={[errors.currentPassword]} />
          </Field>

          <Field data-invalid={Boolean(errors.newPassword)} className="gap-1.5">
            <FieldLabel>Mật khẩu mới</FieldLabel>
            <Input
              type="password"
              {...register("newPassword")}
              placeholder="Ít nhất 8 ký tự"
              aria-invalid={errors.newPassword ? "true" : undefined}
            />
            <FieldError errors={[errors.newPassword]} />
          </Field>

          <Field
            data-invalid={Boolean(errors.confirmPassword)}
            className="gap-1.5"
          >
            <FieldLabel>Nhập lại mật khẩu mới</FieldLabel>
            <Input
              type="password"
              {...register("confirmPassword")}
              placeholder="Nhập lại mật khẩu mới"
              aria-invalid={errors.confirmPassword ? "true" : undefined}
            />
            <FieldError errors={[errors.confirmPassword]} />
          </Field>

          {errors.root?.server?.message && (
            <p className="text-sm text-red-500">
              {errors.root.server.message}
            </p>
          )}

          <DialogFooter className="mx-0 mb-0 gap-3 p-0 pt-2 sm:justify-end">
            <DialogClose
              render={
                <Button variant="outline" type="button" disabled={isSubmitting}>
                  Đóng
                </Button>
              }
            />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Đang lưu..." : "Lưu thay đổi"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

