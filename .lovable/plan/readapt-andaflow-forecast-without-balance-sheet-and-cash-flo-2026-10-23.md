# Readapt AndaFlow: forecast without balance sheet and cash flow, data entered through wizards

The brief you pasted stops after Global Design Rule 2. This plan covers everything up to that point. Send the rest of the brief (modules, Invested Capital definition, reports list) and I will add it to this plan before building.

## Before vs after

| Area | Today | After |
|---|---|---|
| Financial Statements | P&L, Cash flow, Balance sheet tabs | P&L and Invested Capital only |
| Working capital drivers (DSO/DIO/DPO) | Feed the balance sheet and cash flow | Kept. They feed Invested Capital (receivables + inventory − payables + fixed assets) |
| Products, Materials, BOM, Resources | Editable grids on the page | Page shows a short summary and action cards ("Add product", "Edit BOM", "Import CSV"). Each action opens a step-by-step wizard or popup form |
| Customers & Sales | Invoice list and detail tables shown right away | "Upload invoices" wizard and "Add customer" form. Invoice lists only appear inside a generated report |
| Charts | Bubble charts load when the page opens | Empty page with report options (chart type, time unit, date range, customers/products) and a **Generate Report** button. Charts and linked details appear only after you click it |
| Reports & Analytics | Some content shows on load | Choose a report, then **Generate Report** |
| Dashboard | Opens with KPIs | Stays available as the one view you choose to open. Cash and balance-sheet KPIs replaced by Invested Capital and return on invested capital |
| Drivers & Assumptions | Editable grids per tab | Kept as forms per tab (editing happens there), with no browsable tables |

## How the new pages will look

```text
Products & Materials
+--------------------------------------------------+
| 9 products · 14 materials · 3 resources          |
| [+ Add product] [+ Add material] [Edit BOM]      |
| [Set constraint times] [Import CSV]              |
+--------------------------------------------------+
   -> each button opens a wizard: Details > Pricing > BOM > Constraint time > Review

Charts / Reports
+--------------------------------------------------+
| Report: [Products - total throughput  v]         |
| Time unit: [Month v]  Period: [Last 6 months v]  |
| Filter: [All customers v] [All products v]       |
|                              [Generate Report]   |
+--------------------------------------------------+
| (empty until generated, then chart + details)    |
+--------------------------------------------------+

Financial Statements
[ P&L ] [ Invested Capital ]   Monthly | Variance
```

## Steps
1. Remove the Cash flow and Balance sheet tabs, their export sheets and the assumption note. Add an Invested Capital statement with export.
2. Change the Dashboard's cash/balance KPIs to Invested Capital and return on invested capital.
3. Swap the editable grids for wizards and popup forms on Products & Materials, Customers & Sales, and Admin users.
4. Charts and Reports start empty and only show results after you click Generate Report.
5. Update tests and run them: Invested Capital calculation, no cash flow or balance sheet output.

## Technical details
- Engine: replace `buildStatements` cashflow/balance with `investedCapital` lines (AR, inventory, AP, net working capital, fixed assets net, total invested capital, ROIC = annualised EBIT after tax ÷ average invested capital). Drop opening cash, equity and the cash-related parts of `FIN_ASSUMPTIONS`. Keep capex and D&A only for the fixed-asset roll-forward.
- Wizards: shadcn Dialog with React Hook Form + Zod, multi-step state, same Supabase writes as now.
- Generate-on-demand: report parameters held in local state; queries run only when the button is clicked (`enabled` flag), so they don't fire when the page opens.
- No database schema changes are needed for these steps.
