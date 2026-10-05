let LOCALE = "en-US";
let CURRENCY = "USD";
export function setFormat(locale: string, currency: string) {
  LOCALE = locale || "en-US";
  CURRENCY = currency || "USD";
}
export const money = (n: number, compact = false) =>
  new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, notation: compact ? "compact" : "standard", maximumFractionDigits: compact ? 1 : 0 }).format(n || 0);
export const money2 = (n: number) => new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, maximumFractionDigits: 2 }).format(n || 0);
export const num = (n: number, d = 0) => new Intl.NumberFormat(LOCALE, { maximumFractionDigits: d, minimumFractionDigits: d }).format(n || 0);
export const pct = (n: number, d = 1) => `${n >= 0 ? "" : ""}${num(n, d)}%`;
export const signedPct = (n: number, d = 1) => `${n > 0 ? "+" : ""}${num(n, d)}%`;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function periodLabel(period: number, fyStart = 1) {
  return MONTHS[(period - 1 + fyStart - 1) % 12];
}
