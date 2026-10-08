import type { Agg } from "./sales";

export type BubbleSize = "throughput" | "constraintHours" | "revenue";

/** Bubble areas cannot be negative; preserve signed values in the sales aggregate. */
export function bubbleMagnitude(sale: Agg, metric: BubbleSize): number | null {
  if (metric === "constraintHours" && sale.profitVelocity == null) return null;
  return Math.max(0, sale[metric]);
}

/** Stable entity ordering keeps colors aligned across charts, table sorts and time units. */
export function entityColors(ids: string[]): Record<string, string> {
  return Object.fromEntries([...new Set(ids)].sort().map((id, index) => [id, `var(--entity-chart-${index + 1}, oklch(var(--entity-chart-lightness) var(--entity-chart-chroma) calc(${index} * var(--entity-chart-hue-step))))`]));
}