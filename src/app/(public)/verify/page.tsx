"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-api";
import { BRAND_NAME } from "@/lib/brand";
import { Button, Card, Input, PageHeader } from "@/components/ui";

function VerifyContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { refresh } = useAuth();

  const [email, setEmail] = useState(params.get("email") ?? "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (token.trim().length < 4) { setErr("Enter the code from your email."); return; }
    setErr(null);
    setBusy(true);
    try {
      await api.verifyOtp({ email, token: token.trim() });
      await refresh();
      router.replace("/browse");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not verify code.");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!email) { setErr("Enter your email first."); return; }
    setResending(true);
    setErr(null);
    try {
      await api.resendOtp({ email });
      setResent(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not resend. Try again shortly.");
    } finally {
      setResending(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PageHeader title="Enter your code" />
      <p className="-mt-2 text-sm text-stone-500">
        We emailed an 8-digit code to{" "}
        {email ? (
          <span className="font-semibold text-stone-900">{email}</span>
        ) : (
          "your email address"
        )}
        .
      </p>

      {err && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{err}</div>
      )}

      <div className="space-y-1">
        <label className="text-sm font-medium text-stone-700">Email</label>
        <Input
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium text-stone-700">Verification code</label>
        <Input
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="••••••••"
          value={token}
          onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 8))}
          className="text-center text-xl font-black tracking-[0.4em]"
          required
        />
      </div>

      <Button type="submit" disabled={busy} className="w-full">
        {busy ? "Verifying…" : "Verify and continue"}
      </Button>

      <div className="border-t border-stone-100 pt-3 text-center">
        {resent ? (
          <p className="text-xs text-stone-500">New code sent — check your inbox.</p>
        ) : (
          <button
            type="button"
            onClick={resend}
            disabled={resending}
            className="text-xs text-stone-400 underline hover:text-stone-700 disabled:opacity-50"
          >
            {resending ? "Sending…" : "Didn't get a code? Resend"}
          </button>
        )}
      </div>

      <p className="text-center text-xs text-stone-400">
        Code expires after 1 hour.
      </p>
    </form>
  );
}

export default function VerifyPage() {
  return (
    <div className="mx-auto max-w-md py-16">
      <Card className="p-8">
        <Suspense fallback={
          <div className="text-center text-sm text-stone-400">Loading…</div>
        }>
          <VerifyContent />
        </Suspense>
      </Card>
      <p className="mt-4 text-center text-xs text-stone-400">
        Wrong email?{" "}
        <a href="/signup" className="underline hover:text-stone-700">
          Go back to sign up
        </a>
      </p>
    </div>
  );
}
