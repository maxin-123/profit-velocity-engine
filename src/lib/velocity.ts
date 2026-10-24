// Profit velocity on the forecast model — pure. Inputs come from buildFinance products + production routings.
// TPU = forecast throughput ÷ forecast units (price − material cost, volume-weighted over the horizon).
// CT/unit = cycle minutes on the product's constraint machine (max target cycle in its routing) ÷ 60.
// PV = TPU ÷ CT/unit hours. Plant constraint = machine with the highest load vs. available hours (hours per period × months).
import { constraintFor, type Routing } from "@/lib/production";

export interface VelProduct { id: string; sku: string; name: string; volume: number[]; price: number[]; materialCost: number[]; maxPotential?: number }
export interface VelRouting extends Routing { productId: string }
export interface VelMachine { id: string; name: string; availableHours: number }

export interface VelRow { id: string; sku: string; name: string; units: number; revenue: number; throughput: number; price: number; tpu: number; ctHrs: number; pv: number | null; rank: number; score: number; mixPct: number; constraintMachine: string | null; plantCtHrs: number }

export function productVelocity(products: VelProduct[], routings: VelRouting[], machines: VelMachine[], capacityHoursOverride?: number | null) {
  const H = products[0]?.volume.length ?? 0;
  const load = new Map<string, number>();
  const base = products.map((p) => {
    const units = p.volume.reduce((a, v) => a + v, 0);
    const revenue = p.volume.reduce((a, v, t) => a + v * (p.price[t] ?? 0), 0);
    const throughput = revenue - p.volume.reduce((a, v, t) => a + v * (p.materialCost[t] ?? 0), 0);
    const r = routings.filter((x) => x.productId === p.id);
    for (const x of r) load.set(x.machineId, (load.get(x.machineId) ?? 0) + (x.cycleMin * units) / 60);
    const cm = constraintFor(r);
    const ctHrs = (r.find((x) => x.machineId === cm)?.cycleMin ?? 0) / 60;
    return { p, units, revenue, throughput, r, cm, ctHrs };
  });
  let plant: VelMachine | null = null, best = -1;
  for (const m of machines) {
    const cap = m.availableHours * H; const l = load.get(m.id) ?? 0;
    const pct = cap > 0 ? l / cap : l > 0 ? Infinity : 0;
    if (pct > best) { best = pct; plant = m; }
  }
  const totalUnits = base.reduce((a, b) => a + b.units, 0);
  const rows: VelRow[] = base.map((b) => {
    const tpu = b.units > 0 ? b.throughput / b.units : 0;
    return { id: b.p.id, sku: b.p.sku, name: b.p.name, units: b.units, revenue: b.revenue, throughput: b.throughput, price: b.units > 0 ? b.revenue / b.units : 0, tpu,
      ctHrs: b.ctHrs, pv: b.ctHrs > 0 ? tpu / b.ctHrs : null, rank: 0, score: 0, mixPct: totalUnits > 0 ? (b.units / totalUnits) * 100 : 0,
      constraintMachine: machines.find((m) => m.id === b.cm)?.name ?? null,
      plantCtHrs: (b.r.find((x) => x.machineId === plant?.id)?.cycleMin ?? 0) / 60 };
  });
  const sorted = [...rows].sort((a, b) => (b.pv ?? -Infinity) - (a.pv ?? -Infinity));
  const maxPv = Math.max(0, ...rows.map((r) => r.pv ?? 0));
  sorted.forEach((r, i) => { r.rank = i + 1; r.score = maxPv > 0 && r.pv != null ? Math.max(0, (r.pv / maxPv) * 100) : 0; });
  const capacityHours = capacityHoursOverride && capacityHoursOverride > 0 ? capacityHoursOverride : (plant?.availableHours ?? 0) * H;
  const usedHours = rows.reduce((a, r) => a + r.plantCtHrs * r.units, 0);
  const throughput = rows.reduce((a, r) => a + r.throughput, 0);
  return { rows, plant, capacityHours, usedHours, utilization: capacityHours > 0 ? usedHours / capacityHours : 0, avgPV: usedHours > 0 ? throughput / usedHours : 0, throughput };
}

/** TOC optimal mix: fill plant-constraint hours by PV rank; each product capped at max potential (per month × H) or its forecast units. */
export function optimalMix(v: ReturnType<typeof productVelocity>, maxPotential: Record<string, number>, H: number) {
  let left = v.capacityHours; let throughput = 0;
  const plan = [...v.rows].sort((a, b) => a.rank - b.rank).map((r) => {
    const demand = maxPotential[r.id] > 0 ? maxPotential[r.id] * H : r.units;
    const units = r.plantCtHrs > 0 ? Math.max(0, Math.min(demand, left / r.plantCtHrs)) : demand;
    left -= units * r.plantCtHrs; throughput += units * r.tpu;
    return { id: r.id, sku: r.sku, units, demand };
  });
  const tot = plan.reduce((a, p) => a + p.units, 0);
  return { plan: plan.map((p) => ({ ...p, mixPct: tot > 0 ? (p.units / tot) * 100 : 0 })), throughput, unusedHours: Math.max(0, left) };
}
