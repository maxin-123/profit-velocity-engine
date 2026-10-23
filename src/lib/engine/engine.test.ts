import { describe, it, expect } from "vitest";
import { computeScenario, optimalMix, profitVelocity, throughputPerUnit, contributionMargin, velocityScores, buildStatements, investedCapital } from "./index";
import { can } from "../permissions";

const products = [
  { id: "a", sku: "A", name: "Alpha", price: 100, freight: 2, commission: 3, variableLabor: 10, constraintMinutes: 30, bom: [{ materialId: "m1", qty: 2 }] },
  { id: "b", sku: "B", name: "Beta", price: 80, freight: 1, commission: 1, variableLabor: 5, constraintMinutes: 10, bom: [{ materialId: "m1", qty: 1 }] },
];
const materials = [{ id: "m1", code: "M1", name: "Steel", unitCost: 10, currency: "USD" }];
const drivers = {
  pricePct: {}, materialPct: {}, inflationPct: {}, fx: { USD: 1 },
  mix: { a: 50, b: 50 }, totalVolume: Array(12).fill(100), overhead: Array(12).fill(1000),
};

describe("unit economics (README worked example)", () => {
  it("T, CM and PV follow the definitions", () => {
    // Alpha: TVC = 2×10 + 2 + 3 = 25 → T = 75, CM = 65, PV = 75 / 0.5h = 150/h
    expect(throughputPerUnit(100, 25)).toBe(75);
    expect(contributionMargin(75, 10)).toBe(65);
    expect(profitVelocity(75, 30)).toBe(150);
  });
  it("Beta outranks Alpha on PV despite lower price", () => {
    const r = computeScenario({ products, materials, drivers, constraintCapacityHours: 1000 });
    const a = r.products.find((p) => p.id === "a")!;
    const b = r.products.find((p) => p.id === "b")!;
    expect(a.throughput).toBe(75);
    expect(b.throughput).toBe(68); // 80 − (10 + 1 + 1)
    expect(b.pv).toBeCloseTo(408); // 68 / (10/60)
    expect(b.rank).toBe(1);
    expect(b.score).toBe(100);
    expect(a.score).toBeCloseTo((150 / 408) * 100);
  });
  it("period profit = Σ(volume × T) − opex", () => {
    const r = computeScenario({ products, materials, drivers, constraintCapacityHours: 1000 });
    // 50×75 + 50×68 − 1000 = 6150 per period
    expect(r.periods[0].profit).toBeCloseTo(6150);
    expect(r.totals.profit).toBeCloseTo(6150 * 12);
  });
  it("velocity score is 0–100 vs best", () => {
    expect(velocityScores([50, 100, 0])).toEqual([50, 100, 0]);
  });
});

describe("drivers", () => {
  it("price and material % deltas apply on top of base", () => {
    const r = computeScenario({ products, materials, drivers: { ...drivers, pricePct: { a: 10 }, materialPct: { m1: 50 } }, constraintCapacityHours: 1000 });
    // Alpha price 110, materials 2×15=30 → T = 110 − 35 = 75
    expect(r.products.find((p) => p.id === "a")!.throughput).toBeCloseTo(75);
  });
  it("FX converts material cost by currency", () => {
    const r = computeScenario({ products, materials: [{ ...materials[0], currency: "EUR" }], drivers: { ...drivers, fx: { EUR: 2 } }, constraintCapacityHours: 1000 });
    expect(r.products.find((p) => p.id === "a")!.materialCost).toBeCloseTo(40);
  });
  it("volumes are allocated by mix × total volume", () => {
    const r = computeScenario({ products, materials, drivers: { ...drivers, mix: { a: 25, b: 75 } }, constraintCapacityHours: 1000 });
    expect(r.products.find((p) => p.id === "b")!.annualVolume).toBeCloseTo(75 * 12);
  });
});

describe("constraint capacity", () => {
  it("flags plans exceeding constraint hours", () => {
    // per period: 50×0.5h + 50×(1/6)h = 33.3h
    const r = computeScenario({ products, materials, drivers, constraintCapacityHours: 30 });
    expect(r.overCapacity).toBe(true);
    const r2 = computeScenario({ products, materials, drivers, constraintCapacityHours: 40 });
    expect(r2.overCapacity).toBe(false);
  });
  it("optimal mix fills capacity by PV rank", () => {
    const r = computeScenario({ products, materials, drivers, constraintCapacityHours: 30 });
    const opt = optimalMix(r, 30);
    expect(opt.plan[0].sku).toBe("B");
    expect(opt.plan[0].units).toBeCloseTo(50);
    // remaining 30 − 8.33 = 21.67h → 43.3 Alpha units
    expect(opt.plan[1].units).toBeCloseTo(43.33, 1);
  });
});

describe("statements", () => {
  it("produces only P&L and invested capital", () => {
    const r = computeScenario({ products, materials, drivers, constraintCapacityHours: 1000 });
    const s = buildStatements(r) as Record<string, unknown>;
    expect(Object.keys(s).sort()).toEqual(["invested", "pnl", "roic"]);
  });
  it("invested capital = AR + inventory − AP + fixed assets", () => {
    const r = computeScenario({ products, materials, drivers, constraintCapacityHours: 1000 });
    const ic = investedCapital(r);
    const get = (k: string) => ic.lines.find((l) => l.key === k)!.values[0];
    const p = r.periods[0];
    expect(get("ar")).toBeCloseTo((p.revenue * r.wc.dso) / 30);
    expect(get("ic")).toBeCloseTo(get("ar") + get("inv") + get("ap") + get("fixed"));
  });
});

describe("permissions", () => {
  it("viewer cannot write", () => {
    expect(can("viewer", "edit")).toBe(false);
    expect(can("viewer", "delete")).toBe(false);
    expect(can("viewer", "export")).toBe(true);
  });
  it("analyst cannot access admin", () => {
    expect(can("analyst", "manage")).toBe(false);
    expect(can("analyst", "audit")).toBe(false);
    expect(can("analyst", "delete")).toBe(false);
  });
  it("analyst can lock only own scenarios", () => {
    expect(can("analyst", "lock", { ownerId: "u1", userId: "u1" })).toBe(true);
    expect(can("analyst", "lock", { ownerId: "u2", userId: "u1" })).toBe(false);
    expect(can("admin", "lock", { ownerId: "u2", userId: "u1" })).toBe(true);
  });
});
