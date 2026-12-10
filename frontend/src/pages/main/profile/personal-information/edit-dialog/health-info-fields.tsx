
"use client";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { HealthInfoFieldsProps } from "./types";

export default function HealthInfoFields({
  register,
  errors,
}: HealthInfoFieldsProps) {
  return (
    <div className="space-y-4">
      <h3 className="text-base font-medium text-gray-800 dark:text-white/90">
        Thông tin sức khỏe
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel>Tuổi</FieldLabel>
          <Input
            type="number"
            min="1"
            max="119"
            placeholder="Nhập tuổi"
            {...register("age", {
              setValueAs: (value) => value === "" ? "" : Number(value),
            })}
          />
          <FieldError>{errors.age?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel>Giới tính</FieldLabel>
          <select
            className="h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
            {...register("gender")}
          >
            <option value="">Chọn giới tính</option>
            <option value="male">Nam</option>
            <option value="female">Nữ</option>
            <option value="other">Khác</option>
          </select>
          <FieldError>{errors.gender?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel>Chiều cao (cm)</FieldLabel>
          <Input
            type="number"
            min="1"
            max="300"
            placeholder="Ví dụ: 170"
            {...register("height", {
              setValueAs: (value) => value === "" ? "" : Number(value),
            })}
          />
          <FieldError>{errors.height?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel>Cân nặng (kg)</FieldLabel>
          <Input
            type="number"
            min="1"
            max="500"
            placeholder="Ví dụ: 65"
            {...register("weight", {
              setValueAs: (value) => value === "" ? "" : Number(value),
            })}
          />
          <FieldError>{errors.weight?.message}</FieldError>
        </Field>

        <Field className="sm:col-span-2">
          <FieldLabel>Mức độ vận động</FieldLabel>
          <select
            className="h-10 w-full rounded-md border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700"
            {...register("activityLevel")}
          >
            <option value="">Chọn mức độ vận động</option>
            <option value="sedentary">Ít vận động</option>
            <option value="light">Vận động nhẹ</option>
            <option value="moderate">Vừa phải</option>
            <option value="active">Năng động</option>
            <option value="very_active">Rất năng động</option>
          </select>
          <FieldError>{errors.activityLevel?.message}</FieldError>
        </Field>

        <Field className="sm:col-span-2">
          <FieldLabel>Bệnh lý / Tình trạng sức khỏe</FieldLabel>
          <Textarea
            placeholder="Ví dụ: Tiểu đường type 2, cao huyết áp..."
            {...register("medicalConditions.0")}
          />
        </Field>

        <Field className="sm:col-span-2">
          <FieldLabel>Dị ứng thực phẩm</FieldLabel>
          <Textarea
            placeholder="Ví dụ: Dị ứng hải sản, đậu phộng..."
            {...register("allergies.0")}
          />
        </Field>
      </div>
    </div>
  );
}
