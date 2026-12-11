import { z } from "zod";

export const addressSchema = z.object({
  country: z.string().trim().min(1, "Vui lòng nhập quốc gia"),
  cityState: z.string().trim().min(1, "Vui lòng nhập tỉnh/thành phố"),
});

export type AddressFormData = z.infer<typeof addressSchema>;