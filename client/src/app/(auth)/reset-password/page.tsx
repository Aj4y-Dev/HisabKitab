"use client";

import { useState, type FormEvent, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Lock,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import AuthCard from "@/components/auth/AuthCard";
import FormField from "@/components/auth/FormField";
import PasswordStrengthMeter from "@/components/auth/PasswordStrengthMeter";
import { useAuthControllerResetPassword } from "@/api/generated/auth/auth";
import { getErrorMessage } from "@/api/errors";

function InvalidLinkState() {
  return (
    <>
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 dark:bg-red-400/10">
        <AlertTriangle
          className="h-6 w-6 text-red-500 dark:text-red-400"
          strokeWidth={2}
        />
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
        Invalid or expired link
      </h1>
      <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
        This password reset link is invalid or has expired. Request a new one
        to continue.
      </p>
      <Link
        href="/forgot-password"
        className="mt-8 flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent"
      >
        Request a new link
      </Link>
    </>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const resetPassword = useAuthControllerResetPassword();

  const [form, setForm] = useState({ newPassword: "", confirmPassword: "" });
  const [errors, setErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  // "expired"/"invalid" are the same sentinel tokens the mock
  // /auth/reset-password handler recognizes — recognizing them client-side
  // too means both states are reachable straight from the URL, not only
  // after a submit round-trip.
  const [tokenInvalid, setTokenInvalid] = useState(
    token === "expired" || token === "invalid",
  );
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
    if (!validate()) return;

    try {
      await resetPassword.mutateAsync({
        data: { token, newPassword: form.newPassword },
      });
      setDone(true);
      setTimeout(() => router.push("/login"), 2500);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "This reset link is invalid or has expired.",
      );
      if (message.toLowerCase().includes("expired") || message.toLowerCase().includes("invalid")) {
        setTokenInvalid(true);
        return;
      }
      setFormError(message);
    }
  }

  const submitting = resetPassword.isPending;
  const showInvalidLink = !token || tokenInvalid;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />

      <main className="relative flex items-center justify-center bg-white px-6 py-12 dark:bg-dark-bg">
        <Link
          href="/login"
          className="absolute left-6 top-6 flex items-center gap-1.5 text-sm font-medium text-muted-text transition-colors hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.25} />
          Back to login
        </Link>

        <AuthCard>
          {showInvalidLink ? (
            <InvalidLinkState />
          ) : done ? (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                <CheckCircle2
                  className="h-6 w-6 text-steel-blue dark:text-sky-accent"
                  strokeWidth={2}
                />
              </div>
              <h1 className="mt-4 text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                Password updated
              </h1>
              <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                Redirecting you to login...
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                Set a new password
              </h1>
              <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                Choose a strong password you haven&apos;t used before.
              </p>

              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-8 space-y-5"
              >
                <div>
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
                  <PasswordStrengthMeter password={form.newPassword} />
                </div>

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
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-400"
                  >
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-70"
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
        </AuthCard>
      </main>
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
