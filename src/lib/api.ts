// Typed client for the Reloved REST API (/api/*).
//
// Auth is cookie-based (HttpOnly session cookie set by the server).
// The browser attaches it to every same-origin request automatically —
// no token handling in JavaScript at all.
import type { Claim, Listing, ThankStory } from "./types";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { ...headers, ...(init?.headers as object) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed: ${path}`);
  return data as T;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  karmaPoints: number;
  createdAt: string;
}

/** Returns the first word of a name, trimmed. Falls back to the full name. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export const api = {
  health: () => req<{ ok: boolean }>("/api/health"),
  signup: (p: { name: string; email: string; password: string; phone?: string }) =>
    req<{ user: PublicUser; needsVerification: boolean }>("/api/auth/signup", { method: "POST", body: JSON.stringify(p) }),
  signin: (p: { email: string; password: string }) =>
    req<{ user: PublicUser }>("/api/auth/signin", { method: "POST", body: JSON.stringify(p) }),
  signout: () => req<{ ok: boolean }>("/api/auth/signout", { method: "POST" }),
  me: () => req<{ user: PublicUser }>("/api/auth/me"),
  verifyOtp: (p: { email: string; token: string }) =>
    req<{ user: PublicUser }>("/api/auth/verify-otp", { method: "POST", body: JSON.stringify(p) }),
  resendOtp: (p: { email: string }) =>
    req<{ ok: boolean }>("/api/auth/resend", { method: "POST", body: JSON.stringify(p) }),
  listings: (q?: string, category?: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (category && category !== "All") sp.set("category", category);
    const s = sp.toString();
    return req<{ items: Listing[] }>(`/api/listings${s ? `?${s}` : ""}`);
  },
  myListings: () => req<{ items: Listing[] }>("/api/listings?mine=true"),
  createListing: (p: Omit<Listing, "id" | "donorId" | "needsReview" | "status" | "deliveryCode" | "createdAt" | "lockedClaimId" | "lockedByName">) =>
    req<{ item: Listing }>("/api/listings", { method: "POST", body: JSON.stringify(p) }),
  listing: (id: string) => req<{ item: Listing }>(`/api/listings/${id}`),
  claims: (params?: { listingId?: string; recipientId?: string; status?: string }) => {
    const sp = new URLSearchParams();
    if (params?.listingId) sp.set("listingId", params.listingId);
    if (params?.recipientId) sp.set("recipientId", params.recipientId);
    if (params?.status) sp.set("status", params.status);
    const s = sp.toString();
    return req<{ claims: Claim[] }>(`/api/claims${s ? `?${s}` : ""}`);
  },
  listingClaims: (listingId: string) =>
    req<{ claims: Claim[] }>(`/api/claims?listingId=${listingId}`),
  createClaim: (p: { listingId: string; recipientId: string; recipientName: string; deliveryMethod: "pickup" | "courier" }) =>
    req<{ claim: Claim; listing: Listing }>("/api/claims", { method: "POST", body: JSON.stringify(p) }),
  claimAction: (id: string, action: "choose" | "confirm_pickup" | "confirm_receipt") =>
    req<{ claim: Claim; listing: Listing }>(`/api/claims/${id}`, { method: "PATCH", body: JSON.stringify({ action }) }),
  stories: () => req<{ stories: ThankStory[] }>("/api/stories"),
  adminQueue: () =>
    req<{
      queue: {
        claim: Claim;
        listingId: string;
        listingTitle: string;
        donorPhone: string;
      }[];
    }>("/api/admin/queue"),
  createStory: (p: { claimId: string; note: string; photo?: string }) =>
    req<{ story: ThankStory }>("/api/stories", { method: "POST", body: JSON.stringify(p) }),
};
