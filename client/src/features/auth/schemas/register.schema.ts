import { z } from "zod";

// Matches RegisterDto exactly ({ phone, email, fullName } — both phone
// and email are required, there's no "one of" choice at this step).
export const detailsStepSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name."),
  email: z.string().trim().min(1, "Enter your email address.").email("Enter a valid email address."),
  phone: z
    .string()
    .trim()
    .min(1, "Enter your phone number.")
    .regex(/^\+?\d{7,15}$/, "Enter a valid phone number."),
});
export type DetailsStepValues = z.infer<typeof detailsStepSchema>;

// Matches VerifyOtpDto's `otp` constraint (@minLength 6 @maxLength 6).
export const otpStepSchema = z.object({
  otp: z.string().length(6, "Enter the 6-digit code."),
});
export type OtpStepValues = z.infer<typeof otpStepSchema>;

// Matches ChoosePlanDto's tenantType enum — see manual-types.ts's
// ChoosePlanResponse comment for why this is "business"/"family", not
// a pricing plan.
export const workspaceTypeStepSchema = z.object({
  tenantType: z.enum(["business", "family"], {
    message: "Choose what you'll use HisabKitab for.",
  }),
});
export type WorkspaceTypeStepValues = z.infer<typeof workspaceTypeStepSchema>;

// Matches SetPasswordDto's `password` constraint (@minLength 8) plus a
// client-only confirm field the backend never sees.
export const passwordStepSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters."),
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Passwords don't match.",
    path: ["confirmPassword"],
  });
export type PasswordStepValues = z.infer<typeof passwordStepSchema>;
