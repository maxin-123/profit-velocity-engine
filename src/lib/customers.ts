// Module D customer analytics — pure.
// Throughput = revenue − material cost. Profit velocity = throughput per constraint-minute used,
// where constraint minutes = quantity × product constraint cycle time (max target run cycle in its routing).

export interface CustLine { customerId: string; productId: string; quantity: number; unitPrice: number; materialCost: number; constraintMin: number }
export interface CustomerStat { id: string; revenue: number; materialCost: number; throughput: number; constraintMinutes: number; pv: number | null; units: number }

export function customerStats(lines: CustLine[]): CustomerStat[] {
  const m = new Map<string, CustomerStat>();
  for (const l of lines) {
    const s = m.get(l.customerId) ?? { id: l.customerId, revenue: 0, materialCost: 0, throughput: 0, constraintMinutes: 0, pv: null, units: 0 };
    s.revenue += l.quantity * l.unitPrice;
    s.materialCost += l.quantity * l.materialCost;
    s.constraintMinutes += l.quantity * l.constraintMin;
    s.units += l.quantity;
    m.set(l.customerId, s);
  }
  return [...m.values()].map((s) => ({ ...s, throughput: s.revenue - s.materialCost, pv: s.constraintMinutes > 0 ? (s.revenue - s.materialCost) / s.constraintMinutes : null }));
}

export function overallPV(stats: CustomerStat[]) {
  const t = stats.reduce((a, s) => a + s.throughput, 0), min = stats.reduce((a, s) => a + s.constraintMinutes, 0);
  return min > 0 ? t / min : 0;
}
export const topBy = (stats: CustomerStat[], key: "revenue" | "throughput", n = 10) => [...stats].sort((a, b) => b[key] - a[key]).slice(0, n);
/** Largest customers (by revenue) whose average profit velocity is below the overall average. */
export function belowAveragePV(stats: CustomerStat[], n = 10) {
  const avg = overallPV(stats);
  return { avg, list: [...stats].filter((s) => s.pv != null && s.pv < avg).sort((a, b) => b.revenue - a.revenue).slice(0, n) };
}
export function pareto(stats: CustomerStat[], key: "revenue" | "throughput" = "revenue") {
  const sorted = [...stats].sort((a, b) => b[key] - a[key]);
  const total = sorted.reduce((a, s) => a + s[key], 0);
  let run = 0;
  return sorted.map((s) => { run += s[key]; return { id: s.id, value: s[key], cumulativePct: total > 0 ? (run / total) * 100 : 0 }; });
}
