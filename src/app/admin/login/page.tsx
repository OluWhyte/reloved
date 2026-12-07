"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Button, Input, Alert, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-api";

export default function AdminLoginPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // Sign in via the regular auth flow (sets HttpOnly cookie)
      const err = await api.signin({ email, password })
        .then(() => null)
        .catch((e: Error) => e.message);

      if (err) { setError(err); return; }

      // Refresh auth context then check admin role via the stats endpoint
      await refresh();
      const res = await fetch("/api/admin/stats", { credentials: "include" });

      if (!res.ok) {
        setError("Your account does not have admin access.");
        await api.signout();
        return;
      }

      router.push("/admin/dashboard");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
      <div className="w-full max-w-sm space-y-6">
        <PageHeader
          title="Admin"
          subtitle="Sign in to the Reloved admin panel"
          className="text-center [&>h1]:text-center [&>p]:text-center"
        />
        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wide text-stone-600">Email</label>
              <Input type="email" placeholder="you@example.com" value={email}
                onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wide text-stone-600">Password</label>
              <Input type="password" placeholder="••••••••" value={password}
                onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            </div>
            {error && <Alert variant="error">{error}</Alert>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
