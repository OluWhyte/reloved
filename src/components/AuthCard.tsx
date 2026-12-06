"use client";
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-api";
import { BRAND_NAME } from "@/lib/brand";
import { Card, Button, Input, PageHeader } from "@/components/ui";

type Errors = Partial<Record<"name" | "email" | "password" | "phone" | "general", string>>;

function Field({ label, error, children }: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="text-sm font-medium text-stone-700">{label}</label>
      {children}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

export function AuthCard({ mode }: { mode: "signup" | "signin" }) {
  const { signup, signin } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const redirectTo = params.get("redirect") ?? "/browse";
  const [name, setName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Errors = {};
    if (mode === "signup" && name.trim().length < 2) errs.name = "Enter your first name.";
    if (!email.trim()) errs.email = "Enter your email address.";
    if (password.length < 6) errs.password = "Password must be at least 6 characters.";
    if (mode === "signup" && phone.trim().length < 7) errs.phone = "Enter a valid phone number.";
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    setErrors({});
    setBusy(true);
    const fullName = `${name.trim()} ${lastName.trim()}`.trim();

    if (mode === "signup") {
      const result = await signup(fullName, email, password, phone);
      setBusy(false);
      if (result.error) { setErrors({ general: result.error }); return; }
      router.push(
        result.needsVerification
          ? `/verify?email=${encodeURIComponent(email)}${redirectTo !== "/browse" ? `&redirect=${encodeURIComponent(redirectTo)}` : ""}`
          : redirectTo
      );
    } else {
      const error = await signin(email, password);
      setBusy(false);
      if (error) { setErrors({ general: error }); return; }
      router.push(redirectTo);
    }
  };

  return (
    <div className="mx-auto max-w-md py-10">
      <Card className="space-y-5 p-6 sm:p-8">
        <PageHeader
          title={mode === "signup" ? `Join ${BRAND_NAME}` : "Welcome back"}
        />
        {errors.general && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{errors.general}</p>
        )}
        <form onSubmit={submit} className="space-y-4">
          {mode === "signup" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name" error={errors.name}>
                <Input placeholder="First name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Last name">
                <Input placeholder="Optional" value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </Field>
            </div>
          )}
          <Field label="Email" error={errors.email}>
            <Input placeholder="you@example.com" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password" error={errors.password}>
            <div className="relative">
              <Input
                placeholder="Min 6 characters"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-3 flex items-center text-stone-400 hover:text-stone-700"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  /* eye-off */
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-5 0-9-4-9-7a9.77 9.77 0 012.168-3.168M6.343 6.343A9.956 9.956 0 0112 5c5 0 9 4 9 7a9.77 9.77 0 01-1.343 2.657M15 12a3 3 0 11-6 0 3 3 0 016 0zM3 3l18 18" />
                  </svg>
                ) : (
                  /* eye */
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.477 0 8.268 2.943 9.542 7-1.274 4.057-5.065 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
            {mode === "signin" && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setErrors({ general: "Password reset is coming soon. Please contact support for now." })}
                  className="text-xs text-stone-400 hover:text-stone-700"
                >
                  Forgot password?
                </button>
              </div>
            )}
          </Field>
          {mode === "signup" && (
            <Field label="Phone / WhatsApp" error={errors.phone}>
              <Input placeholder="+234..." value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
          )}
          <Button className="w-full" type="submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "signup" ? "Sign up free" : "Sign in"}
          </Button>
        </form>
        <p className="text-center text-sm text-stone-500">
          {mode === "signup" ? (
            <>Have an account?{" "}<Link href="/signin" className="font-semibold text-stone-900 underline">Sign in</Link></>
          ) : (
            <>New here?{" "}<Link href="/signup" className="font-semibold text-stone-900 underline">Create account</Link></>
          )}
        </p>
      </Card>
    </div>
  );
}
