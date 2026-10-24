// Production / constraint logic — pure, no I/O.

/**
 * Effective cycle time formula (minutes per unit). Configurable per company (project_settings.cycle_formula).
 *  Equation A (setup captured):
 *    "run_time": cycle + setup ÷ run minutes   (chosen default; used when setup AND run time are captured)
 *    "units":    cycle + setup ÷ units produced
 *    If the chosen denominator is missing, the other one is used when available.
 *  Equation B (setup not captured, or no denominator): cycle time only.
 *  Cycle time = actual cycle when captured, otherwise the target cycle (routing).
 */
export type CycleFormula = "run_time" | "units";
export interface RunInput { targetCycle: number; actualCycle?: number | null; setupMin?: number | null; minutesRun?: number | null; units?: number | null }

export function effectiveCycleTime(r: RunInput, formula: CycleFormula = "run_time"): number {
  const cycle = r.actualCycle != null && r.actualCycle > 0 ? r.actualCycle : r.targetCycle;
  const setup = r.setupMin ?? null;
  if (setup == null || setup <= 0) return cycle; // Equation B
  const run = r.minutesRun != null && r.minutesRun > 0 ? r.minutesRun : null;
  const units = r.units != null && r.units > 0 ? r.units : null;
  const denom = formula === "run_time" ? (run ?? units) : (units ?? run);
  return denom ? cycle + setup / denom : cycle; // Equation A, else B
}

export interface Routing { machineId: string; sequence: number; setupMin: number; cycleMin: number }
/** The constraint for a product = routed machine with the maximum run cycle time (targets). */
export function constraintFor(routing: Routing[]): string | null {
  let best: Routing | null = null;
  for (const r of routing) if (r.cycleMin > 0 && (!best || r.cycleMin > best.cycleMin)) best = r;
  return best?.machineId ?? null;
}

export interface Machine { id: string; name: string; availableHours: number }
export interface LoadRow { machineId: string; name: string; cycleMin: number; volume: number; runLoadHrs: number; setupHrs: number; totalLoadHrs: number; availableHrs: number; loadPct: number | null; isConstraint: boolean; over: boolean }

/**
 * Production report for one product. Run load = cycle × volume / 60; Setups = setups × setup minutes / 60;
 * Load % = Total Load / Available Hrs. Highest Load % is flagged as the constraint; > 100% is flagged as over.
 */
export function productLoad(routing: Routing[], volume: number, machines: Machine[], setupsCount = 1): LoadRow[] {
  const rows = [...routing].sort((a, b) => a.sequence - b.sequence).map((r) => {
    const m = machines.find((x) => x.id === r.machineId);
    const runLoadHrs = (r.cycleMin * volume) / 60;
    const setupHrs = volume > 0 ? (r.setupMin * setupsCount) / 60 : 0;
    const totalLoadHrs = runLoadHrs + setupHrs;
    const availableHrs = m?.availableHours ?? 0;
    return { machineId: r.machineId, name: m?.name ?? "—", cycleMin: r.cycleMin, volume, runLoadHrs, setupHrs, totalLoadHrs, availableHrs,
      loadPct: availableHrs > 0 ? totalLoadHrs / availableHrs : null, isConstraint: false, over: false };
  });
  let max = -1, idx = -1;
  rows.forEach((r, i) => { if (r.loadPct != null && r.loadPct > max) { max = r.loadPct; idx = i; } r.over = (r.loadPct ?? 0) > 1; });
  if (idx >= 0) rows[idx].isConstraint = true;
  return rows;
}

/** Runs whose actual setup exceeded the machine's upper limit. */
export function setupExceedances<T extends { machineId: string; setupMin: number | null }>(runs: T[], upper: Record<string, number>) {
  return runs.filter((r) => r.setupMin != null && upper[r.machineId] != null && upper[r.machineId] > 0 && r.setupMin > upper[r.machineId]);
}
