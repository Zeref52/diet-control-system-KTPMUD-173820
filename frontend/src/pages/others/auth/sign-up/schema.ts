
import { z } from "zod";

export const signUpSchema = z
  .object({
    fname: z.string().trim().min(1, "Vui lòng nhập họ"),
    lname: z.string().trim().min(1, "Vui lòng nhập tên"),
    email: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập email")
      .email("Địa chỉ email không hợp lệ"),
    password: z
      .string()
      .min(8, "Mật khẩu phải có ít nhất 8 ký tự"),
    confirmPassword: z
      .string()
      .min(1, "Vui lòng xác nhận mật khẩu"),
    terms: z.boolean().refine((val) => val === true, {
      message: "Bạn cần đồng ý với Điều khoản sử dụng",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmPassword"],
  });

export type SignUpFormData = z.infer<typeof signUpSchema>;
