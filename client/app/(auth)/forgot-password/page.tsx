"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, User, ArrowRight, Loader2, MailCheck } from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import FormField from "@/components/auth/FormField";
import { apiFetch } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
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

    setSubmitting(true);
    try {
      const res = await apiFetch("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ identifier: identifier.trim() }),
      });

      // Backend always returns 200 with a generic message, even if user
      // doesn't exist — this is intentional to avoid account enumeration.
      await res.json().catch(() => null);
      setSent(true);
    } catch {
      setError("Something went wrong. Try again.");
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
          {sent ? (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-pale-blue-grey)]">
                <MailCheck
                  className="h-6 w-6 text-[var(--color-steel-blue)]"
                  strokeWidth={2}
                />
              </div>

              <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--color-charcoal)]">
                Check your inbox
              </h1>
              <p className="mt-1.5 text-sm text-[var(--color-muted-text)]">
                If an account exists for{" "}
                <span className="font-medium text-[var(--color-charcoal)]">
                  {identifier}
                </span>
                , we&apos;ve sent a link to reset your password. It expires in
                15 minutes.
              </p>

              <button
                onClick={() => setSent(false)}
                className="mt-8 flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] py-2.5 text-sm font-semibold text-[var(--color-charcoal)] transition-colors hover:bg-[var(--color-pale-blue-grey)]"
              >
                Use a different email or phone
              </button>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-charcoal)]">
                Forgot your password?
              </h1>
              <p className="mt-1.5 text-sm text-[var(--color-muted-text)]">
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
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-steel-blue)] py-2.5 text-sm font-semibold text-[var(--color-white)] transition-colors hover:bg-[var(--color-sky-accent)] disabled:cursor-not-allowed disabled:opacity-70"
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
        </motion.div>
      </div>
    </div>
  );
}
