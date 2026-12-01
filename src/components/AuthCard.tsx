"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-api";
import { BRAND_NAME } from "@/lib/brand";
import { Card, Button, Input, Alert, PageHeader } from "@/components/ui";

export function AuthCard({ mode }: { mode: "signup" | "signin" }) {
  const { signup, signin } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const fullName = `${name.trim()} ${lastName.trim()}`.trim();
    const msg = mode === "signup"
      ? await signup(fullName, email, password, phone)
      : await signin(email, password);
    setBusy(false);
    if (msg) { setErr(msg); return; }
    router.push("/");
  };

  return (
    <div className="mx-auto max-w-md py-10">
      <Card className="space-y-5 p-6 sm:p-8">
        <PageHeader
          title={mode === "signup" ? `Join ${BRAND_NAME}` : "Welcome back"}
          subtitle={mode === "signup"
            ? "List items, claim what you need, earn karma points."
            : "Sign in to manage listings, claims and your karma points."}
        />
        {err && <Alert>{err}</Alert>}
        <form onSubmit={submit} className="space-y-3">
          {mode === "signup" && (
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="First name" value={name} onChange={(e) => setName(e.target.value)} />
              <Input placeholder="Last name (optional)" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          )}
          <Input placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input placeholder="Password (min 6 chars)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {mode === "signup" && (
            <Input placeholder="Phone / WhatsApp (admin calls for pickup)" value={phone} onChange={(e) => setPhone(e.target.value)} />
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
