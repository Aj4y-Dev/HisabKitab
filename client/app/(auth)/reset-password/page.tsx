"use client";

import { useState, type FormEvent, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Lock,
  ArrowRight,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import FormField from "@/components/auth/FormField";
import { apiFetch } from "@/lib/api";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [form, setForm] = useState({ newPassword: "", confirmPassword: "" });
  const [errors, setErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  function handleChange(
    field: "newPassword" | "confirmPassword",
    value: string,
  ) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function validate() {
    const next: typeof errors = {};

    if (!form.newPassword) next.newPassword = "Enter a new password.";
    else if (form.newPassword.length < 8)
      next.newPassword = "Password must be at least 8 characters.";

    if (!form.confirmPassword) next.confirmPassword = "Confirm your password.";
    else if (form.newPassword !== form.confirmPassword)
      next.confirmPassword = "Passwords don't match.";

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!token) {
      setFormError("This reset link is invalid or missing a token.");
      return;
    }
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await apiFetch("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, newPassword: form.newPassword }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(
          data?.message ?? "This reset link is invalid or has expired.",
        );
      }

      setDone(true);
      setTimeout(() => router.push("/login"), 2500);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Something went wrong. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />

      <div className="relative flex items-center justify-center px-6 py-12">
        <Link
          href="/login"
          className="absolute left-6 top-6 flex items-center gap-1.5 text-sm font-medium text-[var(--color-muted-text)] transition-colors hover:text-[var(--color-steel-blue)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.25} />
          Back to login
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-sm"
        >
          {done ? (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-pale-blue-grey)]">
                <CheckCircle2
                  className="h-6 w-6 text-[var(--color-steel-blue)]"
                  strokeWidth={2}
                />
              </div>
              <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--color-charcoal)]">
                Password updated
              </h1>
              <p className="mt-1.5 text-sm text-[var(--color-muted-text)]">
                Redirecting you to login...
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-charcoal)]">
                Set a new password
              </h1>
              <p className="mt-1.5 text-sm text-[var(--color-muted-text)]">
                Choose a strong password you haven&apos;t used before.
              </p>

              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-8 space-y-5"
              >
                <FormField
                  id="newPassword"
                  label="New password"
                  icon={Lock}
                  isPassword
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={form.newPassword}
                  onChange={(e) => handleChange("newPassword", e.target.value)}
                  error={errors.newPassword}
                />

                <FormField
                  id="confirmPassword"
                  label="Confirm new password"
                  icon={Lock}
                  isPassword
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={form.confirmPassword}
                  onChange={(e) =>
                    handleChange("confirmPassword", e.target.value)
                  }
                  error={errors.confirmPassword}
                />

                {formError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600">
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-steel-blue)] py-2.5 text-sm font-semibold text-[var(--color-white)] transition-colors hover:bg-[var(--color-sky-accent)] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting ? (
                    <Loader2
                      className="h-4.5 w-4.5 animate-spin"
                      strokeWidth={2.25}
                    />
                  ) : (
                    <>
                      Reset password
                      <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
