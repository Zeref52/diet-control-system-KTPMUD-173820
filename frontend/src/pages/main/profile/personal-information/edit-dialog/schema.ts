
import { z } from "zod";

const optionalNumber = (message: string, max: number) =>
  z.union([
    z.literal(""),
    z.coerce.number().positive(message).max(max, message),
  ]);

export const personalInfoSchema = z.object({
  firstName: z.string().trim().min(1, "Vui lòng nhập họ"),
  lastName: z.string().trim().min(1, "Vui lòng nhập tên"),

  email: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập email")
    .email("Địa chỉ email không hợp lệ"),

  phone: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập số điện thoại")
    .regex(/^[0-9]{10,11}$/, "Số điện thoại phải có 10–11 chữ số"),

  bio: z.string(),

  age: optionalNumber("Tuổi phải từ 1 đến 119", 119),
  gender: z.enum(["", "male", "female", "other"]),
  height: optionalNumber("Chiều cao phải lớn hơn 0", 300),
  weight: optionalNumber("Cân nặng phải lớn hơn 0", 500),

  activityLevel: z.enum([
    "",
    "sedentary",
    "light",
    "moderate",
    "active",
    "very_active",
  ]),

  medicalConditions: z.array(z.string()),
  allergies: z.array(z.string()),

  facebook: z.string(),
  x: z.string(),
  linkedin: z.string(),
  instagram: z.string(),
  avatarUrl: z.string(),
});

export type PersonalInfoFormData = z.infer<typeof personalInfoSchema>;
