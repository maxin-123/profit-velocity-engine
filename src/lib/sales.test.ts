import { describe, it, expect } from "vitest";
import { aggregateSales, spanUnits } from "./sales";

const lines = [
  { customerId: "c1", productId: "p1", date: "2026-01-01", quantity: 10, unitPrice: 100 },
  { customerId: "c1", productId: "p1", date: "2026-01-10", quantity: 20, unitPrice: 100 },
];

describe("sales analytics", () => {
  it("span covers first to last invoice day inclusive", () => {
    expect(spanUnits(lines, "day")).toBe(10);
    expect(spanUnits(lines, "hour")).toBe(240);
  });
  it("throughput = qty × (price − TVC); units per time divides by span", () => {
    const [a] = aggregateSales(lines, "productId", { p1: 60 }, "day");
    expect(a.revenue).toBe(3000);
    expect(a.throughput).toBe(1200);
    expect(a.unitsPerTime).toBe(3);
    expect(a.revenuePerTime).toBe(300);
  });
});
