// Pure sales analytics for invoice lines — no I/O.
export type TimeUnit = "hour" | "day" | "month";
export const HOURS_PER: Record<TimeUnit, number> = { hour: 1, day: 24, month: 24 * 30.4375 };

export interface SaleLine { customerId: string; productId: string; date: string; quantity: number; unitPrice: number }

/** Number of time units covered by the data (inclusive span, minimum 1). */
export function spanUnits(lines: SaleLine[], unit: TimeUnit) {
  if (!lines.length) return 1;
  const ts = lines.map((l) => new Date(l.date).getTime());
  const hours = (Math.max(...ts) - Math.min(...ts)) / 3_600_000 + 24; // include the last day
  return Math.max(1, hours / HOURS_PER[unit]);
}

export interface Agg {
  id: string; units: number; revenue: number; throughput: number; averageThroughputPerUnit: number | null;
  orders: number; unitsPerTime: number; revenuePerTime: number; constraintHours: number; profitVelocity: number | null;
  averageUnitThroughputMaterial: number | null; // quantity-weighted (price − material cost) per unit
  constraintHoursPerUnit: number | null; // constraint time per unit on the bottleneck
  unitMaterialMargin: number; // running Σ qty × (price − material cost)
}

/**
 * Aggregate by product or customer.
 * tvcByProduct = totally variable cost per unit (materials + freight + commission).
 * materialCostByProduct = material cost per unit only (for the constraint-chart throughput axis).
 */
export function aggregateSales(
  lines: SaleLine[],
  by: "productId" | "customerId",
  tvcByProduct: Record<string, number>,
  unit: TimeUnit,
  constraintMinutesByProduct: Record<string, number> = {},
  materialCostByProduct: Record<string, number> = {},
): Agg[] {
  const span = spanUnits(lines, unit);
  const m = new Map<string, Agg>();
  const missingConstraint = new Set<string>();
  const missingMaterial = new Set<string>();
  for (const l of lines) {
    const k = l[by];
    const a = m.get(k) ?? { id: k, units: 0, revenue: 0, throughput: 0, averageThroughputPerUnit: null, orders: 0, unitsPerTime: 0, revenuePerTime: 0, constraintHours: 0, profitVelocity: null, averageUnitThroughputMaterial: null, constraintHoursPerUnit: null, unitMaterialMargin: 0 };
    a.units += l.quantity;
    a.revenue += l.quantity * l.unitPrice;
    a.throughput += l.quantity * (l.unitPrice - (tvcByProduct[l.productId] ?? 0));
    a.orders += 1;
    const minutes = constraintMinutesByProduct[l.productId];
    if (minutes == null || !Number.isFinite(minutes) || minutes < 0) missingConstraint.add(k);
    else a.constraintHours += l.quantity * minutes / 60;
    const mat = materialCostByProduct[l.productId];
    if (mat == null || !Number.isFinite(mat)) missingMaterial.add(k);
    else a.unitMaterialMargin += l.quantity * (l.unitPrice - mat);
    m.set(k, a);
  }
  return [...m.values()].map((a) => ({ ...a, unitsPerTime: a.units / span, revenuePerTime: a.revenue / span,
    averageThroughputPerUnit: a.units > 0 ? a.throughput / a.units : null,
    profitVelocity: !missingConstraint.has(a.id) && a.constraintHours > 0 ? a.throughput / a.constraintHours : null,
    averageUnitThroughputMaterial: !missingMaterial.has(a.id) && a.units > 0 ? a.unitMaterialMargin / a.units : null,
    constraintHoursPerUnit: !missingConstraint.has(a.id) && a.units > 0 ? a.constraintHours / a.units : null,
  }));
}
