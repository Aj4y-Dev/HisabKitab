"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, User, ArrowRight, Loader2, MailCheck } from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import AuthCard from "@/components/auth/AuthCard";
import FormField from "@/components/auth/FormField";
import { useAuthControllerForgetPassword } from "@/api/generated/auth/auth";
import { getErrorMessage, getErrorStatus, isNetworkError, isTimeoutError } from "@/api/errors";

export default function ForgotPasswordPage() {
  const forgotPassword = useAuthControllerForgetPassword();
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState(false);

  function validate() {
    const value = identifier.trim();
    const isEmail = /^\S+@\S+\.\S+$/.test(value);
    const isPhone = /^(\+?\d{7,15})$/.test(value.replace(/[\s-]/g, ""));

    if (!value) {
      setError("Enter your email or phone number.");
      return false;
    }
    if (!isEmail && !isPhone) {
      setError("Enter a valid email address or phone number.");
      return false;
    }
    setError(undefined);
    return true;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    try {
      await forgotPassword.mutateAsync({
        data: { identifier: identifier.trim() },
      });
      setSent(true);
    } catch (err) {
      const status = getErrorStatus(err);
      // Surface real transport/rate-limit/server failures instead of falsely
      // showing "Check your inbox"; keep anti-enumeration on 404/normal paths.
      if (isNetworkError(err) || isTimeoutError(err) || status === 429 || (status !== undefined && status >= 500)) {
        setError(getErrorMessage(err));
        return;
      }
      setSent(true);
    }
  }

  const submitting = forgotPassword.isPending;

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
          {sent ? (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                <MailCheck
                  className="h-6 w-6 text-steel-blue dark:text-sky-accent"
                  strokeWidth={2}
                />
              </div>

              <h1 className="mt-4 text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                Check your inbox
              </h1>
              <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                If an account exists for{" "}
                <span className="font-medium text-charcoal dark:text-dark-text">
                  {identifier}
                </span>
                , we&apos;ve sent a link to reset your password. It expires in
                15 minutes.
              </p>

              <button
                onClick={() => setSent(false)}
                className="mt-8 flex w-full items-center justify-center gap-2 rounded-lg border border-border py-2.5 text-sm font-semibold text-charcoal transition-colors hover:bg-pale-blue-grey dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface-2"
              >
                Use a different email or phone
              </button>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                Forgot your password?
              </h1>
              <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                Enter the email or phone linked to your account and we&apos;ll
                send you a reset link.
              </p>

              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-8 space-y-5"
              >
                <FormField
                  id="identifier"
                  label="Email or phone number"
                  icon={User}
                  type="text"
                  autoComplete="username"
                  placeholder="you@business.com or 98XXXXXXXX"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setError(undefined);
                  }}
                  error={error}
                />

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
                      Send reset link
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
