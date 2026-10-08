import { describe, it, expect } from "vitest";
import { aggregateSales, spanUnits } from "./sales";
import { profitVelocity } from "./engine";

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
  it("customer units per time follows hour, day and month selections", () => {
    expect(aggregateSales(lines, "customerId", {}, "hour")[0].unitsPerTime).toBe(0.125);
    expect(aggregateSales(lines, "customerId", {}, "day")[0].unitsPerTime).toBe(3);
    expect(aggregateSales(lines, "customerId", {}, "month")[0].unitsPerTime).toBe(30);
  });
  it("product profit velocity uses invoice throughput per constraint hour", () => {
    expect(aggregateSales(lines, "productId", { p1: 60 }, "day", { p1: 15 })[0].profitVelocity).toBe(160);
  });
  it("averages product throughput per unit by quantities sold at different invoice prices", () => {
    const sales = [lines[0], { ...lines[1], unitPrice: 130 }];
    const a = aggregateSales(sales, "productId", { p1: 60 }, "day", { p1: 15 })[0];
    expect(a.averageThroughputPerUnit).toBe(60);
    expect(a.profitVelocity).toBe(240);
    expect(a.profitVelocity).toBe(profitVelocity(60, 15));
  });
  it("matches the Profit Velocity formula when invoice and scenario unit economics match", () => {
    const a = aggregateSales(lines, "productId", { p1: 60 }, "day", { p1: 15 })[0];
    expect(a.averageThroughputPerUnit).toBe(40);
    expect(a.profitVelocity).toBe(profitVelocity(100 - 60, 15));
  });
  it("customer profit velocity divides combined throughput by combined constraint hours", () => {
    const mix = [...lines, { customerId: "c1", productId: "p2", date: "2026-01-10", quantity: 10, unitPrice: 200 }];
    const a = aggregateSales(mix, "customerId", { p1: 60, p2: 100 }, "day", { p1: 15, p2: 30 })[0];
    expect(a.constraintHours).toBe(12.5);
    expect(a.profitVelocity).toBe(176);
    expect(aggregateSales(mix, "customerId", { p1: 60, p2: 100 }, "hour", { p1: 15, p2: 30 })[0].profitVelocity).toBe(176);
  });
  it("does not report profit velocity when constraint times are unavailable or zero", () => {
    expect(aggregateSales(lines, "customerId", {}, "day")[0].profitVelocity).toBeNull();
    expect(aggregateSales(lines, "productId", {}, "day", { p1: 0 })[0].profitVelocity).toBeNull();
  });
  it("constraint chart axes: unit margin = price − material cost, quantity-weighted; CT/unit in hours", () => {
    const sales = [lines[0], { ...lines[1], unitPrice: 130 }];
    const a = aggregateSales(sales, "productId", { p1: 60 }, "day", { p1: 15 }, { p1: 40 })[0];
    expect(a.averageUnitThroughputMaterial).toBe(80);
    expect(a.constraintHoursPerUnit).toBe(0.25);
  });
  it("omits constraint-chart axes when material costs or constraint times are unavailable", () => {
    expect(aggregateSales(lines, "productId", { p1: 60 }, "day", { p1: 15 })[0].averageUnitThroughputMaterial).toBeNull();
    expect(aggregateSales(lines, "productId", { p1: 60 }, "day", {}, { p1: 40 })[0].constraintHoursPerUnit).toBeNull();
  });
});
