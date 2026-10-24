import { describe, it, expect } from "vitest";
import { productVelocity, optimalMix } from "./velocity";
import { buildFinance, type FinanceRaw } from "./finance-data";

const products = [
  { id: "a", sku: "A", name: "A", volume: [10, 10], price: [100, 100], materialCost: [40, 40] },
  { id: "b", sku: "B", name: "B", volume: [20, 20], price: [50, 50], materialCost: [30, 30] },
];
const routings = [
  { productId: "a", machineId: "m1", sequence: 1, setupMin: 0, cycleMin: 30 },
  { productId: "b", machineId: "m1", sequence: 1, setupMin: 0, cycleMin: 6 },
];
const machines = [{ id: "m1", name: "Press", availableHours: 10 }];

describe("profit velocity on the forecast model", () => {
  const v = productVelocity(products, routings, machines);
  it("TPU = price − material cost; PV = TPU ÷ constraint hours per unit", () => {
    const a = v.rows.find((r) => r.id === "a")!, b = v.rows.find((r) => r.id === "b")!;
    expect(a.tpu).toBe(60); expect(a.pv).toBeCloseTo(120);
    expect(b.tpu).toBe(20); expect(b.pv).toBeCloseTo(200);
    expect(b.rank).toBe(1);
  });
  it("throughput equals the P&L throughput for the same products", () => {
    expect(v.throughput).toBe(10 * 2 * 60 + 20 * 2 * 20);
    expect(v.capacityHours).toBe(20); // 10 hrs/period × 2 months
  });
  it("optimal mix fills capacity by PV rank", () => {
    const o = optimalMix(v, {}, 2);
    expect(o.plan[0]).toMatchObject({ id: "b", units: 40 }); // 4 hrs
    expect(o.plan[1].units).toBe(20); // capped at forecast units
    expect(o.unusedHours).toBeCloseTo(6);
    const capped = optimalMix(v, { a: 50 }, 2); // max potential 50/month → demand 100
    expect(capped.plan[1].units).toBeCloseTo(32); // 16 hrs left ÷ 0.5
  });
});

describe("buildFinance adjustments", () => {
  const raw: FinanceRaw = {
    periods: [
      { id: "h", kind: "historic", start_date: "2026-01-01", year: 2026, month: 1 },
      { id: "f", kind: "forecast", start_date: "2026-02-01", year: 2026, month: 2 },
    ] as never,
    products: [{ id: "a", sku: "A", name: "A", price: 100, max_potential_units: 0 }] as never,
    invoices: [], prices: [], costs: [{ product_id: "a", period_id: "f", material_cost: 40 }],
    drivers: [{ category: "vol_method", key: "m", entity_id: "a", period: null, value: 3 }, { category: "vol_abs", key: "u", entity_id: "a", period: null, value: 10 }] as never,
    prior: [],
  };
  it("price % changes revenue and throughput by the same amount", () => {
    expect(buildFinance(raw).totals.throughput).toBe(600);
    expect(buildFinance(raw, { pricePct: 10 }).totals.throughput).toBeCloseTo(700);
  });
  it("scenario price_pct driver is applied to statements", () => {
    const r2 = { ...raw, drivers: [...raw.drivers, { category: "scenario_adj", key: "price_pct", entity_id: null, period: null, value: 10 }] as never };
    expect(buildFinance(r2).totals.revenue).toBeCloseTo(1100);
  });
});
