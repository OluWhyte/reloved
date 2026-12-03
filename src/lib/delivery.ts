export function formatNaira(n: number): string {
  return "₦" + n.toLocaleString("en-NG");
}

export function makeDeliveryCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}
