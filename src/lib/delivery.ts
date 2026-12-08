import { randomInt } from "crypto";

export function formatNaira(n: number): string {
  return "₦" + n.toLocaleString("en-NG");
}

/**
 * Handover code: 6 digits, shown only to the donor and admins.
 *
 * Uses a CSPRNG (`crypto.randomInt`) rather than `Math.random()`: the code is
 * the only proof that a handover happened, so it must not be predictable from
 * previously issued codes. Server-only — never import this from a client
 * component.
 */
export function makeDeliveryCode(): string {
  return randomInt(100000, 1000000).toString();
}

export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}
