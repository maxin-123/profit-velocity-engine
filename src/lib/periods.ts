// Period logic — pure, no I/O. History is captured monthly; review frequency only changes roll-up.
export type ReviewFrequency = "Monthly" | "Quarterly" | "Annual";
export interface PeriodRow { id: string; idx: number; start_date: string; kind: "historic" | "forecast" | string; year: number; month: number }

const pad = (n: number) => String(n).padStart(2, "0");
export const monthStart = (y: number, m: number) => `${y}-${pad(m)}-01`;
export function addMonths(iso: string, n: number) {
  const [y, m] = iso.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return monthStart(Math.floor(t / 12), (t % 12) + 1);
}
export function monthsBetween(a: string, b: string) {
  const [ya, ma] = a.split("-").map(Number); const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
}

/** Validates the setup wizard. Returns an error message or null. */
export function validateSetup(historicStart: string, forecastStart: string, horizonMonths: number): string | null {
  if (!Number.isInteger(horizonMonths) || horizonMonths < 1 || horizonMonths > 120) return "Projection horizon must be 1–120 months";
  if (monthsBetween(historicStart, forecastStart) < 12) return "History must start at least 12 months before the forecast start";
  return null;
}

/** Monthly periods from historic start through the forecast horizon (mirrors the generate_periods DB function). */
export function buildPeriods(historicStart: string, forecastStart: string, horizonMonths: number) {
  const total = monthsBetween(historicStart, forecastStart) + horizonMonths;
  return Array.from({ length: total }, (_, i) => {
    const start = addMonths(historicStart, i);
    const [year, month] = start.split("-").map(Number);
    return { idx: i + 1, start_date: start, kind: start < forecastStart ? "historic" : "forecast", year, month };
  });
}

/** Label of the review bucket a month belongs to. */
export function bucketOf(p: { year: number; month: number }, freq: ReviewFrequency) {
  if (freq === "Annual") return `${p.year}`;
  if (freq === "Quarterly") return `Q${Math.ceil(p.month / 3)} ${p.year}`;
  return new Date(Date.UTC(p.year, p.month - 1, 1)).toLocaleString("en", { month: "short", year: "2-digit", timeZone: "UTC" });
}

/** Rolls monthly flows (sum) or stocks (last value) up to the review frequency. */
export function rollUp(periods: { year: number; month: number }[], values: number[], freq: ReviewFrequency, mode: "flow" | "stock" = "flow") {
  const out: { label: string; value: number }[] = [];
  periods.forEach((p, i) => {
    const label = bucketOf(p, freq);
    const last = out[out.length - 1];
    const v = values[i] ?? 0;
    if (last && last.label === label) last.value = mode === "flow" ? last.value + v : v;
    else out.push({ label, value: v });
  });
  return out;
}
