"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { usePageTitle } from "@/lib/use-page-title";
import { ArrowLeft, User, Lock, ArrowRight, Loader2 } from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import AuthCard from "@/components/auth/AuthCard";
import FormField from "@/components/auth/FormField";
import { useAuthControllerLogin } from "@/api/generated/auth/auth";
import { getErrorCode, getErrorMessage, getErrorStatus } from "@/api/errors";
import { useAuth } from "@/lib/auth-context";
import type { AuthSession } from "@/api/manual-types";

function LoginForm() {
  usePageTitle("Log in");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAccessToken, setUser } = useAuth();
  const login = useAuthControllerLogin();

  // Carries a would-be redirect through login (e.g. an /invite/[token]
  // link opened while signed out) — only ever a same-origin path, never
  // an arbitrary external URL, since it comes straight off our own querystring.
  const redirectTo = (() => {
    const r = searchParams.get("redirect");
    // "/" prefix only, and not "//..." (a protocol-relative URL the
    // browser would treat as a different host) — a real same-origin path.
    return r && r.startsWith("/") && !r.startsWith("//") ? r : "/dashboard";
  })();

  const [form, setForm] = useState({ identifier: "", password: "" });
  const [errors, setErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);

  function handleChange(field: "identifier" | "password", value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function validate() {
    const next: typeof errors = {};
    if (!form.identifier.trim()) {
      next.identifier = "Enter your email or phone number.";
    }
    if (!form.password) {
      next.password = "Enter your password.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!validate()) return;

    try {
      const data = (await login.mutateAsync({
        data: form,
      })) as unknown as AuthSession;
      setAccessToken(data.accessToken);
      setUser(data.user);
      window.location.href = redirectTo;
    } catch (err) {
      const status = getErrorStatus(err);
      const code = getErrorCode(err);

      if (status === 403 && code === "ACCOUNT_SUSPENDED") {
        router.push("/account-suspended");
        return;
      }
      if (status === 429) {
        setFormError(
          getErrorMessage(err, "Too many attempts. Please wait a moment and try again."),
        );
        return;
      }
      if (status === 401) {
        setFormError(getErrorMessage(err, "Incorrect email/phone or password."));
        return;
      }
      setFormError(getErrorMessage(err));
    }
  }

  const submitting = login.isPending;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />

      <main className="relative flex items-center justify-center bg-white px-6 py-12 dark:bg-dark-bg">
        <Link
          href="/"
          className="group absolute left-6 top-6 flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-text transition-all hover:bg-pale-blue-grey hover:text-steel-blue dark:text-dark-muted dark:hover:bg-dark-surface-2 dark:hover:text-sky-accent"
        >
          <ArrowLeft
            className="h-4 w-4 transition-transform group-hover:-translate-x-0.5"
            strokeWidth={2.25}
          />
          Back
        </Link>

        <AuthCard>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Welcome back
          </h1>
          <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
            Sign in to keep your khata up to date.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
            <FormField
              id="identifier"
              label="Email or phone number"
              icon={User}
              type="text"
              autoComplete="username"
              placeholder="you@business.com or 98XXXXXXXX"
              value={form.identifier}
              onChange={(e) => handleChange("identifier", e.target.value)}
              error={errors.identifier}
            />

            <FormField
              id="password"
              label="Password"
              icon={Lock}
              isPassword
              autoComplete="current-password"
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => handleChange("password", e.target.value)}
              error={errors.password}
            />

            <div className="flex items-center justify-end">
              <Link
                href="/forgot-password"
                className="text-sm font-medium text-steel-blue hover:text-sky-accent dark:text-sky-accent dark:hover:text-sky-accent/80"
              >
                Forgot password?
              </Link>
            </div>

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
                  Sign in
                  <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                </>
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-muted-text dark:text-dark-muted">
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              className="font-semibold text-steel-blue hover:text-sky-accent dark:text-sky-accent dark:hover:text-sky-accent/80"
            >
              Create one
            </Link>
          </p>
        </AuthCard>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
