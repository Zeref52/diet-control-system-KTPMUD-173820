"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { addressSchema, type AddressFormData } from "./schema";
import type { EditAddressModalProps } from "./types";

export default function EditAddressModal({
  isOpen,
  onOpenChange,
  initialData,
  onSave,
}: EditAddressModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormData>({
    resolver: zodResolver(addressSchema),
    defaultValues: initialData,
    mode: "onTouched",
  });

  useEffect(() => {
    if (isOpen) reset(initialData);
  }, [isOpen, initialData, reset]);

  const onSubmit = (data: AddressFormData) => {
    onSave(data);
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl p-6 sm:max-w-146 sm:p-10">
        <DialogHeader className="gap-2 pe-14 text-start">
          <DialogTitle className="text-2xl font-semibold text-gray-800 dark:text-white/90">
            Chỉnh sửa địa chỉ
          </DialogTitle>
          <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">
            Cập nhật thông tin địa chỉ của bạn.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
            <Field data-invalid={Boolean(errors.country)} className="gap-1.5">
              <FieldLabel>Quốc gia</FieldLabel>
              <Input
                {...register("country")}
                placeholder="Nhập quốc gia"
                aria-invalid={errors.country ? "true" : undefined}
              />
              <FieldError errors={[errors.country]} />
            </Field>

            <Field data-invalid={Boolean(errors.cityState)} className="gap-1.5">
              <FieldLabel>Tỉnh/Thành phố</FieldLabel>
              <Input
                {...register("cityState")}
                placeholder="Nhập tỉnh/thành phố"
                aria-invalid={errors.cityState ? "true" : undefined}
              />
              <FieldError errors={[errors.cityState]} />
            </Field>
          </div>

          <DialogFooter className="mx-0 mb-0 gap-3 p-0 pt-2 sm:justify-end">
            <DialogClose
              render={
                <Button variant="outline" type="button">
                  Hủy
                </Button>
              }
            />
            <Button type="submit" disabled={isSubmitting}>
              Lưu thay đổi
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}