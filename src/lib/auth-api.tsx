"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, type PublicUser } from "@/lib/api";

/**
 * Auth context — cookie-based.
 *
 * The session lives in an HttpOnly cookie. The client never sees a
 * token; it just asks /api/auth/me "who am I" on load. Sign-out asks
 * the server to clear the cookie. Everything else is automatic.
 */

export interface AuthCtx {
  user: PublicUser | null;
  ready: boolean;
  signup: (name: string, email: string, password: string, phone?: string) => Promise<{ error: string | null; needsVerification: boolean }>;
  signin: (email: string, password: string) => Promise<string | null>;
  signout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const { user } = await api.me();
      setUser(user);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      await refresh();
      setReady(true);
    }, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  const signup: AuthCtx["signup"] = async (name, email, password, phone) => {
    try {
      const { user, needsVerification } = await api.signup({ name, email, password, phone });
      if (!needsVerification) setUser(user);
      return { error: null, needsVerification };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Signup failed", needsVerification: false };
    }
  };

  const signin: AuthCtx["signin"] = async (email, password) => {
    try {
      const { user } = await api.signin({ email, password });
      setUser(user);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Signin failed";
    }
  };

  const signout = useCallback(async () => {
    try { await api.signout(); } catch { /* cookie is cleared best-effort */ }
    setUser(null);
    // Client-side navigation; the cookie is already cleared server-side.
    router.replace("/");
  }, [router]);

  const val = useMemo(
    () => ({ user, ready, signup, signin, signout, refresh }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, ready]
  );
  return <Ctx.Provider value={val}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
