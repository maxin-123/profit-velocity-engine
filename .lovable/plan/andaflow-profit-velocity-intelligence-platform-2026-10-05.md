# AndaFlow — Profit Velocity Intelligence Platform

A secure, multi-company platform where manufacturing finance teams plan scenarios and choose the product mix that makes the most profit per hour of the bottleneck resource (Theory of Constraints). Each company sees only its own data.

## Changes to the brief's tech stack

Some items in the brief can't run on this platform. Each one is swapped for an equivalent that does the same job:

| Brief asks for | We'll use | Why |
|---|---|---|
| Express + JWT + bcrypt | Server functions + the Supabase project you connected (managed sign-in, hashed passwords) | Same server-side checks, less custom security code |
| Postgres migrations + seed script | Supabase migrations, with demo data loaded in a migration | Same result |
| React Router | TanStack Router (already in the project) | The router is built into the framework |
| MUI + MUI X Data Grid | shadcn components + TanStack Table for editable grids | Fits the styling system; looks like Pigment/Anaplan |
| Recharts | Recharts | No change |
| SheetJS export | SheetJS (CSV + .xlsx) | No change |

## Design

The brief sets the look: light mode like Pigment or Anaplan, the Inter font, an 8px spacing grid, calm but dense grids, a deep teal primary with a slate secondary, and green/red for good and bad variances. Because the brief already fixes the design, there's no design-options step.

## Build phases

1. **Base:** theme, collapsible sidebar (a drawer on mobile), top bar with company, scenario picker and user menu, and Login, Signup and Forgot password pages. Signing up creates a company and makes you its first Admin. Joining by invite is also supported.
2. **Data and security:** all the tables from the brief, each tagged with its company. Company-level access rules, a separate roles table (Admin, Analyst, Viewer), an append-only audit log written by database triggers, blocked writes on locked scenarios, and a rule that the last Admin can't be removed. Demo company with 3 users, 9 products, 7 materials, 2 resources, 12 months of data and 4 scenarios.
3. **Products & Materials:** editable lists, a bill-of-materials editor, constraint minutes per product and CSV import. **Drivers & Assumptions:** six tabs with grids that check input as you type (mix must total 100%), a version switcher, change history and restoring old values.
4. **Calculation engine:** a shared, tested module for T, CM, PV, Velocity Score, total profit, capacity checks, optimal mix, and inflation/FX. **Profit Velocity workspace:** sliders that recalculate live, sensitivity charts, a capacity gauge and "Save as scenario".
5. **Scenarios:** create, duplicate, rename, compare up to 4, reset, lock/unlock and an audit tab. **Financial Statements:** P&L, cash flow and balance sheet, with drill-down, variance and export. **Reports:** profit-bridge waterfall, variance, trend and CM charts, filters and a KPI definitions panel.
6. **Admin:** users, invites, roles, deactivation, a permissions matrix, and an audit log with a before/after view. **Settings:** company profile, currency, fiscal year, number format and password. A README and a final check at 375, 768 and 1440 px.

## Technical details

- Routes: `/login`, `/signup`, `/forgot-password`, plus `_authenticated/` for dashboard, scenarios, scenario detail, compare, profit-velocity, financials, drivers, products, reports, admin/users, admin/audit and settings.
- Every mutation runs through `createServerFn` with `requireSupabaseAuth`. A `requireRole` helper checks the user's role through the `has_role` security-definer function. RLS policies use `company_id = current_company_id()`. When a row belongs to another company, the server returns 404.
- Audit triggers run on every business table. Login is recorded by a server function. Role changes and lock/unlock are recorded too.
- `src/lib/engine/*`: pure TypeScript with Vitest tests, including the README worked example. Tests also check that Viewers can't write, Analysts can't open Admin and Company A can't read Company B, using the policy logic plus server-function guards.
- Financial lines are recalculated from drivers whenever drivers are saved, so the dashboard, PV and statements always match.

## Open question

Signup emails (invites and password reset) use Supabase's default email sender unless you set up a custom one.
