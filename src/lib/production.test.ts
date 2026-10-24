import { describe, it, expect } from "vitest";
import { effectiveCycleTime, constraintFor, productLoad, setupExceedances } from "./production";
import { validateSetup, buildPeriods, rollUp } from "./periods";

describe("effective cycle time", () => {
  it("Equation A with run time: cycle + setup / run minutes", () => {
    expect(effectiveCycleTime({ targetCycle: 10, setupMin: 30, minutesRun: 600, units: 60 }, "run_time")).toBeCloseTo(10.05);
  });
  it("Equation A with units option: cycle + setup / units", () => {
    expect(effectiveCycleTime({ targetCycle: 10, setupMin: 30, minutesRun: 600, units: 60 }, "units")).toBeCloseTo(10.5);
  });
  it("Equation B when setup not captured", () => {
    expect(effectiveCycleTime({ targetCycle: 10, minutesRun: 600, units: 60 })).toBe(10);
  });
  it("uses target cycle when actual cycle missing, actual when captured", () => {
    expect(effectiveCycleTime({ targetCycle: 8, actualCycle: null })).toBe(8);
    expect(effectiveCycleTime({ targetCycle: 8, actualCycle: 9 })).toBe(9);
  });
});

describe("constraint and load", () => {
  const routing = [{ machineId: "a", sequence: 1, setupMin: 30, cycleMin: 6 }, { machineId: "b", sequence: 2, setupMin: 60, cycleMin: 12 }];
  const machines = [{ id: "a", name: "A", availableHours: 100 }, { id: "b", name: "B", availableHours: 100 }];
  it("constraint = machine with max run cycle time", () => expect(constraintFor(routing)).toBe("b"));
  it("Load % = Total Load / Available Hrs, highest flagged, >100% flagged", () => {
    const rows = productLoad(routing, 600, machines);
    const b = rows.find((r) => r.machineId === "b")!;
    expect(b.totalLoadHrs).toBeCloseTo(120 + 1);
    expect(b.loadPct).toBeCloseTo(1.21);
    expect(b.isConstraint).toBe(true);
    expect(b.over).toBe(true);
    expect(rows.find((r) => r.machineId === "a")!.isConstraint).toBe(false);
  });
  it("flags setups above upper limit", () => {
    expect(setupExceedances([{ machineId: "a", setupMin: 50 }, { machineId: "a", setupMin: 40 }], { a: 45 })).toHaveLength(1);
  });
});

describe("periods", () => {
  it("requires at least 12 historic months", () => {
    expect(validateSetup("2025-11-01", "2026-10-01", 12)).toMatch(/12 months/);
    expect(validateSetup("2025-10-01", "2026-10-01", 12)).toBeNull();
  });
  it("builds historic + forecast monthly periods", () => {
    const p = buildPeriods("2025-10-01", "2026-10-01", 12);
    expect(p).toHaveLength(24);
    expect(p.filter((x) => x.kind === "historic")).toHaveLength(12);
    expect(p[12].start_date).toBe("2026-10-01");
  });
  it("rolls months up to quarters", () => {
    const p = buildPeriods("2026-01-01", "2027-01-01", 1).slice(0, 6);
    expect(rollUp(p, [1, 2, 3, 4, 5, 6], "Quarterly").map((x) => x.value)).toEqual([6, 15]);
    expect(rollUp(p, [1, 2, 3, 4, 5, 6], "Quarterly", "stock").map((x) => x.value)).toEqual([3, 6]);
  });
});
