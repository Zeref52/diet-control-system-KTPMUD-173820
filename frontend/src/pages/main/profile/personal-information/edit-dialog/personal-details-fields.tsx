
"use client";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { PersonalDetailsFieldsProps } from "./types";

export default function PersonalDetailsFields({
  register,
  errors,
}: PersonalDetailsFieldsProps) {
  return (
    <div className="space-y-4">
      <h3 className="text-base font-medium text-gray-800 dark:text-white/90">
        Thông tin cá nhân
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(errors.firstName)}>
          <FieldLabel className="mb-1.5 block">
            Họ <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register("firstName")}
            type="text"
            placeholder="Nhập họ"
            aria-invalid={errors.firstName ? "true" : undefined}
          />
          <FieldError errors={[errors.firstName]} />
        </Field>

        <Field data-invalid={Boolean(errors.lastName)}>
          <FieldLabel className="mb-1.5 block">
            Tên <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register("lastName")}
            type="text"
            placeholder="Nhập tên"
            aria-invalid={errors.lastName ? "true" : undefined}
          />
          <FieldError errors={[errors.lastName]} />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(errors.email)}>
          <FieldLabel className="mb-1.5 block">
            Địa chỉ email <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register("email")}
            type="email"
            placeholder="vidu@example.com"
            aria-invalid={errors.email ? "true" : undefined}
          />
          <FieldError errors={[errors.email]} />
        </Field>

        <Field data-invalid={Boolean(errors.phone)}>
          <FieldLabel className="mb-1.5 block">
            Số điện thoại <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register("phone")}
            type="text"
            placeholder="Nhập số điện thoại"
            aria-invalid={errors.phone ? "true" : undefined}
          />
          <FieldError errors={[errors.phone]} />
        </Field>
      </div>

      <Field data-invalid={Boolean(errors.bio)}>
        <FieldLabel className="mb-1.5 block">Giới thiệu</FieldLabel>
        <Textarea
          {...register("bio")}
          rows={3}
          placeholder="Viết vài dòng giới thiệu về bản thân..."
          aria-invalid={errors.bio ? "true" : undefined}
        />
        <FieldError errors={[errors.bio]} />
      </Field>
    </div>
  );
}
