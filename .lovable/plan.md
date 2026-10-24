# Put the remaining pages on the new forecast model

Goal: Profit Velocity, Scenario compare, Reports & Analytics and Drivers & Assumptions all show the same numbers as Financial Statements, which use dated prices and costs, projected volumes, production routings and %-of-revenue opex.

## What changes for you

- **Profit Velocity**: each product's throughput per unit comes from that scenario's forecast price minus material cost. Its constraint time comes from the bottleneck machine in its production routing. Annual volume comes from the projected volumes. The ranking, the optimal mix and the "what if" sliders (price %, material %, volume %, mix) recalculate from these. Total throughput and operating profit match the P&L. Saving a what-if still creates a new scenario. It now writes adjusted forecast prices, costs and volumes into that scenario, not the old driver values.
- **Scenario compare**: lines are Revenue, Direct cost, Throughput, Opex, Operating profit, Invested capital and ROIC for each scenario, taken from the same calculation as Financial Statements. Monthly, quarterly and annual roll-up follows Project Setup.
- **Reports & Analytics** (still only after Generate Report):
  - Profit bridge: base to scenario operating profit, split into price/volume, materials and opex.
  - Variance: Revenue, Throughput, Opex, Operating profit and Invested capital.
  - Multi-scenario trend: operating profit by forecast month.
  - Throughput by product. This replaces "contribution margin", because freight and commission are no longer part of the model.
  - The period picker uses the real forecast months instead of fiscal months 1–12.
- **Drivers & Assumptions**: the overlapping old inputs (DSO/DIO/DPO, overhead, freight/commission, cash items) are removed, because Finance Drivers covers them. The page becomes the scenario-level hub: price % and material % adjustments per scenario, constraint capacity (hours available on the bottleneck), plus links into Finance Drivers. The history/restore tab stays.
- The Dashboard and Financial Statements stay the same, and they act as the reference numbers.

## Checks

- Tests: for one scenario, operating profit on Profit Velocity, Compare and Reports equals the P&L total. ROIC on Compare equals ROIC on Financial Statements.
- Preview walk-through: open each of the four pages for the demo scenario and confirm the totals match Financial Statements.

## Technical details

- New pure module `src/lib/velocity.ts`: `productVelocity(finance, routings, machines, runs)` returns per-product `tpu`, `ctPerUnit` (from `constraintFor` / `effectiveCycleTime` in `production.ts`), `pv = tpu / ctPerUnit`, annual volume, throughput, rank, and `optimalMix(capacityHours)` (greedy by PV, capped at max potential units). Adjustments apply to `buildFinance` inputs (price/cost/volume arrays) before `computeFinance`, so the totals come from one place.
- `finance-data.ts`: export `loadFinanceMany(ids)` plus a `buildFinance(raw, adjust?)` option. Compare and Reports call it instead of `loadModels`.
- Profit Velocity "save" writes `product_prices` / `material_costs` forecast rows and `vol_abs` drivers into the duplicated scenario. It never touches historic rows, so the `guard_history` lock is respected.
- Drivers page: remove old engine categories from its tabs; add `scenario_adj` (price_pct, material_pct) and `constraint_capacity_hours` driver keys.
- Once nothing uses them, retire the old `src/lib/engine` statement and PV paths, `loadModels`, `useModel` and `persistResults`. Update `engine.test.ts` to match, or remove it.
- Update the AGENTS.md rule: every financial view derives from `buildFinance` and `computeFinance`.
