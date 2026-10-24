import { describe, it, expect } from "vitest";
import { projectVolume, distribute, validatePct100, computeFinance } from "./finance";

const DIST = [7, 8, 8, 9, 9, 9, 8, 8, 7, 8, 9, 10];
const months = (startMonth: number, n: number) => Array.from({ length: n }, (_, i) => ({ year: 2027 + Math.floor((startMonth - 1 + i) / 12), month: ((startMonth - 1 + i) % 12) + 1 }));

describe("volume projection", () => {
  it("reproduces the annual growth worked example", () => {
    expect(distribute(1000 * 1.05, DIST)).toEqual([73.5, 84, 84, 94.5, 94.5, 94.5, 84, 84, 73.5, 84, 94.5, 105]);
    const q = projectVolume({ history: Array(12).fill(1000 / 12), months: months(1, 12), methodByYear: [4], yoy: [], prev: [], abs: [], annual: [5], distribution: DIST });
    q.forEach((v, i) => expect(v).toBeCloseTo([73.5, 84, 84, 94.5, 94.5, 94.5, 84, 84, 73.5, 84, 94.5, 105][i]));
  });
  it("YOY: same month last year × (1+g)", () => {
    const q = projectVolume({ history: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120], months: months(1, 2), methodByYear: [1], yoy: [10, 0], prev: [], abs: [], annual: [], distribution: DIST });
    expect(q[0]).toBeCloseTo(11); expect(q[1]).toBeCloseTo(20);
  });
  it("% from previous period compounds", () => {
    const q = projectVolume({ history: Array(12).fill(100), months: months(1, 2), methodByYear: [2], yoy: [], prev: [10, 10], abs: [], annual: [], distribution: DIST });
    expect(q[1]).toBeCloseTo(121);
  });
  it("validates 100% totals", () => {
    expect(validatePct100(DIST, "Distribution")).toBeNull();
    expect(validatePct100([40, 40, 10], "AR lag")).toMatch(/100%/);
  });
});

describe("P&L and invested capital", () => {
  const r = computeFinance({
    months: months(1, 2),
    products: [{ id: "a", volume: [10, 10], price: [100, 100], materialCost: [40, 40] }],
    opexPct: { conversion: [10, 10], sales: [5, 5], ga: [5, 5] },
    ic: { arLag: [[40, 45, 15], [40, 45, 15]], inventory: [1, 1], prepaid: [0.5, 0.5], ap: [0.8, 0.8], otherPayables: [0.3, 0.3], depreciationPct: [1, 1] },
    opening: { priorRevenue: [1000], ppe: 5000, startRevenue: 1000, otherAssets: 1000 },
  });
  const v = (k: string, arr = r.pnl) => arr.find((l) => l.key === k)!.values;
  it("computes revenue, throughput, operating profit", () => {
    expect(v("revenue")[0]).toBe(1000);
    expect(v("throughput")[0]).toBe(600);
    expect(v("operating_profit")[0]).toBe(400);
  });
  it("AR = uncollected current + prior month", () => {
    expect(v("ar", r.invested)[0]).toBeCloseTo(1000 * 0.6 + 1000 * 0.15);
  });
  it("invested capital reconciles with its components in every period", () => {
    const comp = ["ar", "inventory", "prepaid", "ap", "other_payables", "ppe", "other_assets"];
    v("ic", r.invested).forEach((ic, t) => expect(ic).toBeCloseTo(comp.reduce((a, k) => a + v(k, r.invested)[t], 0)));
  });
  it("capex = required PP&E − previous PP&E + depreciation", () => {
    const capex = r.memo.find((l) => l.key === "capex")!.values[0];
    expect(capex).toBeCloseTo(5000 - 5000 + 50);
  });
});
