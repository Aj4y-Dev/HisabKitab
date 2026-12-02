import { z } from "zod";

const emailPattern = /^\S+@\S+\.\S+$/;
const phonePattern = /^\+?\d{7,15}$/;

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Enter your email or phone number.")
    .refine(
      (value) => emailPattern.test(value) || phonePattern.test(value.replace(/[\s-]/g, "")),
      "Enter a valid email address or phone number.",
    ),
  password: z.string().min(1, "Enter your password."),
});

export type LoginValues = z.infer<typeof loginSchema>;
