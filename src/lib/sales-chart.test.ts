import { describe, expect, it } from "vitest";
import { aggregateSales } from "./sales";
import { bubbleMagnitude, entityColors } from "./sales-chart";

const lines = [
  { customerId: "c1", productId: "p1", date: "2026-01-01", quantity: 10, unitPrice: 100 },
  { customerId: "c1", productId: "p1", date: "2026-01-10", quantity: 20, unitPrice: 130 },
];
const [product] = aggregateSales(lines, "productId", { p1: 60 }, "day", { p1: 15 });

describe("sales bubble metrics", () => {
  it("sizes throughput by the sum of (invoice selling price minus direct costs) times volume", () => {
    expect(bubbleMagnitude(product, "throughput")).toBe(1800);
  });
  it("sizes constraint consumption by time per unit times units sold in hours", () => {
    expect(bubbleMagnitude(product, "constraintHours")).toBe(7.5);
  });
  it("retains revenue size for customer purchases", () => {
    expect(bubbleMagnitude(product, "revenue")).toBe(3600);
  });
  it("does not invent consumption when constraint times are missing", () => {
    const [missing] = aggregateSales(lines, "productId", { p1: 60 }, "day");
    expect(bubbleMagnitude(missing, "constraintHours")).toBeNull();
  });
  it("preserves negative throughput but does not give bubbles negative areas", () => {
    const [loss] = aggregateSales(lines, "productId", { p1: 150 }, "day", { p1: 15 });
    expect(loss.throughput).toBe(-900);
    expect(bubbleMagnitude(loss, "throughput")).toBe(0);
  });
  it("keeps distinct colors aligned across product charts and reordering", () => {
    const colors = entityColors(["p3", "p1", "p2"]);
    expect(new Set(Object.values(colors)).size).toBe(3);
    expect(entityColors(["p2", "p3", "p1"])).toEqual(colors);
  });
});