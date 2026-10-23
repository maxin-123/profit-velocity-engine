# Rules 3–7 and Modules A–C: dated prices, project setup, production

Built on a fresh data structure (your choice): old products, materials, invoices and scenarios are cleared and new sample data is created in the new format. Section 6.A (projection methods) and later modules are left as placeholders until you send them.

## What you will see

**First-run Project Setup wizard** (opens automatically for a new company, and again from Settings)
1. Review frequency: Monthly / Quarterly / Annual
2. Number of periods to project
3. Historic start date: at least 12 months before the forecast start, enforced with an inline message
4. Review: shows the generated months (historic vs forecast) and saves
5. Projection method per year: a placeholder step ("Growth % — more methods coming") until Section 6.A arrives

**Products** (dialogs only, no grids)
- Add / Edit Product (code, name, family), Add / Edit Material, Edit BOM
- **Set price / Set cost** dialog: pick scenario, product (or material), new value and a "from period" start. It changes that period and later ones only. Historic months are frozen and can't be selected.

**Production** (new sidebar item)
- First screen: choose Discrete or Process. Labels then read "Machine" or "Station" throughout.
- Setup Actions menu: **Add Machines/Stations**, **Edit Machines/Stations**, **Assign Products to Process**. The last two are greyed out until a machine exists.
- Add Machine popup: group, type, number, name, production rate, available hours per period. The popup also shows the running **Total Available Time per Group**.
- Edit Machine: dropdown, then a details popup with Save / Cancel.
- Assign Products: New or Edit. A matrix with machine groups as merged headers over their machines, and rows for Routing sequence, Setup Time and Cycle Time (run).
- Setup limits dialog: Target Setup Time and Upper Limit for each machine.
- **Capture actuals** dialog per run: machine, product, date, minutes run, units produced, actual setup time.
- Constraint per product = the machine with the highest run cycle time (targets).
- **Effective cycle time**, in one documented setting:
  - setup and run time captured: cycle time + setup time ÷ run time (your choice)
  - otherwise: cycle time + setup ÷ units produced when only units are captured
  - neither captured: run cycle time only
  - no actual cycle time: use the target cycle time

**On-demand reports** (Generate Report, each exportable to PDF and Excel)
- Production report per product: Work Centre | Cycle Time | Volume | Run Load | Setups | Total Load | Available Hrs | Load %. The highest Load % is highlighted as the constraint, and anything above 100% is flagged.
- Setup limit report: machines that went over their upper setup limit in a chosen month.
- PDF export added to all existing reports and Financial Statements.

**Across the app**
- Every dialog has Save and Cancel, inline validation, and a confirm step before anything is deleted.
- A light/dark switch in the top bar.
- Monthly/Quarterly/Annual roll-up on Financial Statements, Reports and the Dashboard, following the chosen review frequency.
- Scenarios: duplicating copies prices, costs and drivers for forecast months only. Actuals are shared and never copied or changed.

## Steps
1. Database: new tables, freeze rules, cleanup of old data, new sample data (one migration).
2. Calculation logic: period roll-up, dated price/cost lookup, effective cycle time, load and constraint, with tests.
3. Project Setup wizard and Settings entry.
4. Products dialogs, plus Set price / Set cost.
5. Production module, its dialogs and actuals capture.
6. Production and setup-limit reports, PDF export everywhere, period roll-up, dark mode.
7. Update the forecast engine and the existing pages to read dated prices and costs. Check everything in the preview.

## Technical details
- New tables (company-scoped, with RLS like the existing ones, grants for authenticated/service_role): `project_settings` (review_frequency, horizon_months, historic_start, forecast_start, production_type, cycle_formula), `periods` (start_date, end_date, type historic|forecast, year, month), `product_families`, `product_prices` (product, period, scenario, selling_price), `material_costs` (material, period, scenario, unit_cost), `machine_groups`, `machines` (group, type, number, name, production_rate, available_hours, target_setup_min, upper_setup_min), `routings` (product, machine, sequence, setup_min, cycle_min), `production_runs` (machine, product, run_date, minutes_run, units, setup_min, actual_cycle_min). Plus a view `product_material_cost` (product, period) = Σ bom qty × material cost.
- `products` gets `family_id`; `sku` stays as the product code. The `bom` table keeps its current name (`product_materials`).
- Freezing: a validation trigger blocks insert, update and delete on `product_prices`, `material_costs` and invoice prices for historic periods. A forecast change writes one row per period from the start period onward and never touches earlier rows.
- Scenario duplication only copies forecast-period price, cost and driver rows.
- Cleanup: delete company-scoped products/materials/BOM/invoices/customers/scenarios/drivers/results, then re-seed via an updated `seed_company_data`. The old `resources` / `product_resource_times` are replaced by machines and routings.
- Pure functions in `src/lib/production.ts`: `effectiveCycleTime(input, formula)`, `productLoad(routing, volume, machines)`, `constraintFor(routing)`. Plus `src/lib/periods.ts` for generation and roll-up. Vitest tests for each rule.
- PDF via `jspdf` + `jspdf-autotable`; Excel through the existing exporter.
- Dark mode: a `.dark` class on the root with stored preference; tokens already exist in `styles.css`.
