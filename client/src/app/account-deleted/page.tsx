"use client";

import Link from "next/link";
import { Trash2, Mail, Phone } from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import AuthCard from "@/components/auth/AuthCard";

const SUPPORT_EMAIL = "support@hisabkitab.app";
const SUPPORT_PHONE = "+977-1-4123456";

export default function AccountDeletedPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />

      <main className="relative flex items-center justify-center bg-white px-6 py-12 dark:bg-dark-bg">
        <AuthCard>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 dark:bg-red-400/10">
            <Trash2
              className="h-6 w-6 text-red-500 dark:text-red-400"
              strokeWidth={2}
            />
          </div>

          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            This account was deleted
          </h1>
          <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
            This account has been permanently deleted and can no longer sign
            in or register with the same email or phone. Contact support if
            you&apos;d like to restore it.
          </p>

          <div className="mt-6 space-y-2.5 rounded-lg border border-border bg-pale-blue-grey px-4 py-3.5 dark:border-dark-border dark:bg-dark-surface-2">
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="flex items-center gap-2.5 text-sm font-medium text-charcoal hover:text-steel-blue dark:text-dark-text dark:hover:text-sky-accent"
            >
              <Mail className="h-4 w-4 text-steel-blue dark:text-sky-accent" strokeWidth={2} />
              {SUPPORT_EMAIL}
            </a>
            <a
              href={`tel:${SUPPORT_PHONE}`}
              className="flex items-center gap-2.5 text-sm font-medium text-charcoal hover:text-steel-blue dark:text-dark-text dark:hover:text-sky-accent"
            >
              <Phone className="h-4 w-4 text-steel-blue dark:text-sky-accent" strokeWidth={2} />
              {SUPPORT_PHONE}
            </a>
          </div>

          <Link
            href="/contact"
            className="mt-6 flex w-full items-center justify-center rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent"
          >
            Contact support
          </Link>
          <Link
            href="/login"
            className="mt-3 flex w-full items-center justify-center rounded-lg border border-border py-2.5 text-sm font-semibold text-charcoal transition-colors hover:bg-pale-blue-grey dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface-2"
          >
            Back to login
          </Link>
        </AuthCard>
      </main>
    </div>
  );
}
