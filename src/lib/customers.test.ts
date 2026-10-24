import { describe, it, expect } from "vitest";
import { customerStats, overallPV, belowAveragePV, topBy, pareto } from "./customers";

const lines = [
  { customerId: "a", productId: "p", quantity: 10, unitPrice: 100, materialCost: 40, constraintMin: 10 }, // T 600, 100 min → 6
  { customerId: "b", productId: "q", quantity: 20, unitPrice: 50, materialCost: 30, constraintMin: 2 },   // T 400, 40 min → 10
  { customerId: "c", productId: "p", quantity: 30, unitPrice: 100, materialCost: 40, constraintMin: 10 }, // T 1800, 300 min → 6
];

describe("customer analytics", () => {
  const s = customerStats(lines);
  it("throughput = revenue − material cost; PV = T per constraint minute", () => {
    const a = s.find((x) => x.id === "a")!;
    expect(a.throughput).toBe(600); expect(a.pv).toBe(6);
  });
  it("overall PV is throughput-weighted", () => expect(overallPV(s)).toBeCloseTo(2800 / 440));
  it("lists largest customers below the overall average PV", () => {
    expect(belowAveragePV(s).list.map((x) => x.id)).toEqual(["c", "a"]);
  });
  it("top by throughput and pareto cumulative %", () => {
    expect(topBy(s, "throughput")[0].id).toBe("c");
    const p = pareto(s);
    expect(p[p.length - 1].cumulativePct).toBeCloseTo(100);
    expect(p[0].cumulativePct).toBeCloseTo((3000 / 5000) * 100);
  });
});
