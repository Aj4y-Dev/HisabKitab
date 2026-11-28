"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import {
  User,
  Mail,
  Lock,
  Phone,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Check,
  ShieldCheck,
  CircleDollarSign,
} from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import FormField from "@/components/auth/FormField";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

type Step = "register" | "otp" | "plan" | "password" | "success";

const STEP_ORDER: Step[] = ["register", "otp", "plan", "password"];
const OTP_DURATION_SECONDS = 150; // 2:30

type RegisterForm = { fullName: string; email: string; phone: string };
type PasswordForm = { password: string; confirmPassword: string };
type TenantType = "business" | "family";

const TENANT_TYPES: { id: TenantType; name: string; tagline: string }[] = [
  {
    id: "business",
    name: "Business",
    tagline: "Track dues, payments, and stock for your shop or business",
  },
  {
    id: "family",
    name: "Family",
    tagline: "Keep a shared household or personal ledger",
  },
];

function formatTime(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function RegisterPage() {
  const router = useRouter();
  const { setAccessToken } = useAuth();
  const [step, setStep] = useState<Step>("register");

  const [registerForm, setRegisterForm] = useState<RegisterForm>({
    fullName: "",
    email: "",
    phone: "",
  });
  const [registerErrors, setRegisterErrors] = useState<Partial<RegisterForm>>(
    {},
  );

  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);

  // Signed, short-lived token from AuthService — not the user's actual
  // id. Each registration step returns a fresh one to carry forward to
  // the next step.
  const [registrationToken, setRegistrationToken] = useState<string | null>(
    null,
  );

  const [selectedTenantType, setSelectedTenantType] =
    useState<TenantType | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);

  const [passwordForm, setPasswordForm] = useState<PasswordForm>({
    password: "",
    confirmPassword: "",
  });
  const [passwordErrors, setPasswordErrors] = useState<Partial<PasswordForm>>(
    {},
  );

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // ---- OTP countdown ----
  const [secondsLeft, setSecondsLeft] = useState(OTP_DURATION_SECONDS);
  const [resending, setResending] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startCountdown = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setSecondsLeft(OTP_DURATION_SECONDS);
    intervalRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => {
    if (step !== "otp") return;
    // Starts the interval timer when entering the OTP step; startCountdown
    // resets secondsLeft as part of (re)starting that external timer.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startCountdown();

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [step, startCountdown]);

  function goBack() {
    const idx = STEP_ORDER.indexOf(step);
    if (idx <= 0) {
      // Return to wherever the user actually came from (e.g. homepage
      // "Get Started" button), instead of forcing them to /login.
      router.back();
      return;
    }
    setFormError(null);
    setStep(STEP_ORDER[idx - 1]);
  }

  // ---- Step 1: Register ----
  function validateRegister() {
    const next: Partial<RegisterForm> = {};
    if (!registerForm.fullName.trim()) next.fullName = "Enter your full name.";
    if (!registerForm.email.trim()) next.email = "Enter your email address.";
    else if (!/^\S+@\S+\.\S+$/.test(registerForm.email))
      next.email = "Enter a valid email address.";
    if (!registerForm.phone.trim()) next.phone = "Enter a phone number.";
    setRegisterErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submitRegister() {
    const res = await apiFetch("/auth/register", {
      method: "POST",
      body: JSON.stringify(registerForm),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.message ?? "Couldn't send OTP. Try again.");
    }

    const data = await res.json();
    setRegistrationToken(data.registrationToken);
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!validateRegister()) return;

    setSubmitting(true);
    try {
      await submitRegister();
      setStep("otp");
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Something went wrong. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ---- Step 2: Verify OTP ----
  async function handleOtpSubmit(e: FormEvent) {
    e.preventDefault();
    setOtpError(null);
    if (!/^\d{6}$/.test(otp)) {
      setOtpError("Enter the 6-digit code.");
      return;
    }
    if (!registrationToken) {
      setOtpError("Something went wrong — please restart registration.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch("/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ registrationToken, otp }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message ?? "Invalid or expired code.");
      }

      const data = await res.json(); // { message, registrationToken, nextStep }
      setRegistrationToken(data.registrationToken);
      setStep("plan");
    } catch (err) {
      setOtpError(
        err instanceof Error ? err.message : "Something went wrong. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Calls the real resend endpoint backed by AuthService.resendCode().
  // ResendOtpDto only takes `identifier` (email or phone) — we use the
  // email collected in step 1 since that's what's shown to the user.
  async function handleResendOtp() {
    setOtpError(null);
    setResending(true);
    try {
      const res = await apiFetch("/auth/resend-otp", {
        method: "POST",
        body: JSON.stringify({ identifier: registerForm.email }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        // Surfaces backend messages as-is, e.g. "Current OTP is still
        // valid. Please wait before requesting another." or
        // "Account is already verified."
        throw new Error(
          data?.message ?? "Couldn't resend the code. Try again.",
        );
      }

      const data = await res.json(); // { message, registrationToken, nextStep }
      if (data.registrationToken) setRegistrationToken(data.registrationToken);

      setOtp("");
      startCountdown();
    } catch (err) {
      setOtpError(
        err instanceof Error
          ? err.message
          : "Couldn't resend the code. Try again.",
      );
    } finally {
      setResending(false);
    }
  }

  // ---- Step 3: Choose plan ----
  async function handlePlanContinue() {
    if (!selectedTenantType) {
      setPlanError("Pick an option to continue.");
      return;
    }
    if (!registrationToken) {
      setPlanError("Something went wrong — please restart registration.");
      return;
    }
    setPlanError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch("/auth/choose-plan", {
        method: "POST",
        body: JSON.stringify({
          registrationToken,
          tenantType: selectedTenantType,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message ?? "Couldn't save your plan. Try again.");
      }

      const data = await res.json(); // { message, registrationToken, nextStep }
      setRegistrationToken(data.registrationToken);
      setStep("password");
    } catch (err) {
      setPlanError(
        err instanceof Error ? err.message : "Something went wrong. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ---- Step 4: Set password ----
  function validatePassword() {
    const next: Partial<PasswordForm> = {};
    if (!passwordForm.password) next.password = "Create a password.";
    else if (passwordForm.password.length < 8)
      next.password = "Use at least 8 characters.";
    if (passwordForm.confirmPassword !== passwordForm.password)
      next.confirmPassword = "Passwords don't match.";
    setPasswordErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!validatePassword()) return;
    if (!registrationToken) {
      setFormError("Something went wrong — please restart registration.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch("/auth/set-password", {
        method: "POST",
        body: JSON.stringify({
          registrationToken,
          password: passwordForm.password,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(
          data?.message ?? "Couldn't create your account. Try again.",
        );
      }

      const data = await res.json(); // { accessToken, user } — refreshToken set as httpOnly cookie
      setAccessToken(data.accessToken);

      setStep("success");
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 1200);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Something went wrong. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const stepIndex = STEP_ORDER.indexOf(step);
  const otpExpired = secondsLeft === 0;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />

      <div className="relative flex items-center justify-center px-6 py-12">
        {step !== "success" && (
          <button
            type="button"
            onClick={goBack}
            className="group absolute left-6 top-6 flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-muted-text)] transition-all hover:bg-[var(--color-pale-blue-grey)] hover:text-[var(--color-steel-blue)] cursor-pointer"
          >
            <ArrowLeft
              className="h-4 w-4 transition-transform group-hover:-translate-x-0.5"
              strokeWidth={2.25}
            />
            Back
          </button>
        )}

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-sm"
        >
          {step !== "success" && (
            <div className="mb-8 flex items-center gap-1.5">
              {STEP_ORDER.map((s, i) => (
                <div
                  key={s}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    i <= stepIndex
                      ? "bg-[var(--color-steel-blue)]"
                      : "bg-[var(--color-border)]"
                  }`}
                />
              ))}
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === "register" && (
              <motion.div
                key="register"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.3 }}
              >
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-charcoal)]">
                  Create your account
                </h1>
                <p className="mt-1.5 text-sm text-[var(--color-muted-text)]">
                  Start keeping a digital khata in minutes.
                </p>

                <form
                  onSubmit={handleRegisterSubmit}
                  noValidate
                  className="mt-8 space-y-5"
                >
                  <FormField
                    id="fullName"
                    label="Full name"
                    icon={User}
                    autoComplete="name"
                    placeholder="Anisha Shrestha"
                    value={registerForm.fullName}
                    onChange={(e) =>
                      setRegisterForm((f) => ({
                        ...f,
                        fullName: e.target.value,
                      }))
                    }
                    error={registerErrors.fullName}
                  />

                  <FormField
                    id="email"
                    label="Email address"
                    icon={Mail}
                    type="email"
                    autoComplete="email"
                    placeholder="you@business.com"
                    value={registerForm.email}
                    onChange={(e) =>
                      setRegisterForm((f) => ({ ...f, email: e.target.value }))
                    }
                    error={registerErrors.email}
                  />

                  <FormField
                    id="phone"
                    label="Phone number"
                    icon={Phone}
                    type="tel"
                    autoComplete="tel"
                    placeholder="98XXXXXXXX"
                    value={registerForm.phone}
                    onChange={(e) =>
                      setRegisterForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    error={registerErrors.phone}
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
                        Continue
                        <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                      </>
                    )}
                  </button>
                </form>

                <p className="mt-8 text-center text-sm text-[var(--color-muted-text)]">
                  Already have an account?{" "}
                  <Link
                    href="/login"
                    className="font-semibold text-[var(--color-steel-blue)] hover:text-[var(--color-sky-accent)]"
                  >
                    Sign in
                  </Link>
                </p>
              </motion.div>
            )}

            {step === "otp" && (
              <motion.div
                key="otp"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.3 }}
              >
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-charcoal)]">
                  Verify your details
                </h1>
                <p className="mt-1.5 text-sm text-[var(--color-muted-text)]">
                  We sent a 6-digit code to {registerForm.email}.
                </p>

                <form
                  onSubmit={handleOtpSubmit}
                  noValidate
                  className="mt-8 space-y-5"
                >
                  <FormField
                    id="otp"
                    label="Verification code"
                    icon={ShieldCheck}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="123456"
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    error={otpError ?? undefined}
                  />

                  <div className="flex items-center justify-between text-sm">
                    <span
                      className={
                        otpExpired
                          ? "font-medium text-red-600"
                          : "text-[var(--color-muted-text)]"
                      }
                    >
                      {otpExpired
                        ? "Code expired"
                        : `Code expires in ${formatTime(secondsLeft)}`}
                    </span>

                    {otpExpired && (
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={resending}
                        className="font-semibold text-[var(--color-steel-blue)] hover:text-[var(--color-sky-accent)] disabled:opacity-60"
                      >
                        {resending ? "Resending…" : "Resend code"}
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || otpExpired}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-steel-blue)] py-2.5 text-sm font-semibold text-[var(--color-white)] transition-colors hover:bg-[var(--color-sky-accent)] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {submitting ? (
                      <Loader2
                        className="h-4.5 w-4.5 animate-spin"
                        strokeWidth={2.25}
                      />
                    ) : (
                      <>
                        Verify
                        <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                      </>
                    )}
                  </button>
                </form>
              </motion.div>
            )}

            {step === "plan" && (
              <motion.div
                key="plan"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.3 }}
              >
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-charcoal)]">
                  What&apos;s this khata for?
                </h1>
                <p className="mt-1.5 text-sm text-[var(--color-muted-text)]">
                  Free for your first month, either way.
                </p>

                <div className="mt-8 space-y-3">
                  {TENANT_TYPES.map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => {
                        setSelectedTenantType(type.id);
                        setPlanError(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg border px-4 py-3.5 text-left transition-colors ${
                        selectedTenantType === type.id
                          ? "border-[var(--color-steel-blue)] bg-[var(--color-pale-blue-grey)]"
                          : "border-[var(--color-border)] hover:border-[var(--color-steel-blue)]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <CircleDollarSign
                          className="h-5 w-5 text-[var(--color-steel-blue)]"
                          strokeWidth={2}
                        />
                        <div>
                          <p className="text-sm font-semibold text-[var(--color-charcoal)]">
                            {type.name}
                          </p>
                          <p className="text-xs text-[var(--color-muted-text)]">
                            {type.tagline}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {planError && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600">
                    {planError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handlePlanContinue}
                  disabled={submitting}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-steel-blue)] py-2.5 text-sm font-semibold text-[var(--color-white)] transition-colors hover:bg-[var(--color-sky-accent)] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting ? (
                    <Loader2
                      className="h-4.5 w-4.5 animate-spin"
                      strokeWidth={2.25}
                    />
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                    </>
                  )}
                </button>
              </motion.div>
            )}

            {step === "password" && (
              <motion.div
                key="password"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.3 }}
              >
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-charcoal)]">
                  Set a password
                </h1>
                <p className="mt-1.5 text-sm text-[var(--color-muted-text)]">
                  Last step — secure your account.
                </p>

                <form
                  onSubmit={handlePasswordSubmit}
                  noValidate
                  className="mt-8 space-y-5"
                >
                  <FormField
                    id="password"
                    label="Password"
                    icon={Lock}
                    isPassword
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={passwordForm.password}
                    onChange={(e) =>
                      setPasswordForm((f) => ({
                        ...f,
                        password: e.target.value,
                      }))
                    }
                    error={passwordErrors.password}
                  />

                  <FormField
                    id="confirmPassword"
                    label="Confirm password"
                    icon={Lock}
                    isPassword
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) =>
                      setPasswordForm((f) => ({
                        ...f,
                        confirmPassword: e.target.value,
                      }))
                    }
                    error={passwordErrors.confirmPassword}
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
                        Create account
                        <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                      </>
                    )}
                  </button>
                </form>
              </motion.div>
            )}

            {step === "success" && (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex flex-col items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-pale-blue-grey)] px-6 py-10 text-center"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-marigold)]">
                  <Check
                    className="h-6 w-6 text-[var(--color-charcoal)]"
                    strokeWidth={2.5}
                  />
                </div>
                <h2 className="mt-4 text-lg font-semibold text-[var(--color-charcoal)]">
                  Account created
                </h2>
                <p className="mt-1 text-sm text-[var(--color-muted-text)]">
                  Taking you to your dashboard…
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
