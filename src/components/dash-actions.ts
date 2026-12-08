"use client";
import { api } from "@/lib/api";
import type { Claim } from "@/lib/types";

// Dashboard claim actions — all state changes go through the claims API.
export function useDashboardActions(rerender: () => void) {
  const run = async (
    c: Claim,
    action: "confirm_pickup" | "confirm_receipt",
    code?: string
  ) => {
    try {
      await api.claimAction(c.id, action, code);
    } catch {
      // ignore — UI stays consistent with last known state
    }
    rerender();
  };
  const confirmPickup = (claim: Claim) => run(claim, "confirm_pickup");
  const confirmReceipt = (claim: Claim, code: string) => run(claim, "confirm_receipt", code);
  return { confirmPickup, confirmReceipt };
}
