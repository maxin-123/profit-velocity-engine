import { createFileRoute, Link } from "@tanstack/react-router";
import { Area, ComposedChart as AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { Plus, GitCompare, Play, AlertTriangle } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { useModel } from "@/lib/data";
import { Kpi, LoadingBlock, PageHeader, Panel, ErrorBanner, EmptyState, KPI_DEFS } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { money, num, periodLabel } from "@/lib/format";
import { variance, investedCapital } from "@/lib/engine";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — AndaFlow" }, { name: "description", content: "Scenario KPIs and trends." }, { property: "og:title", content: "Dashboard — AndaFlow" }, { property: "og:description", content: "Scenario KPIs and trends." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Dashboard,
});

const tick = { fontSize: 11, fill: "var(--color-muted-foreground)" };

function Dashboard() {
  const ws = useWorkspace();
  const m = useModel(ws.scenarioId);
  const base = useModel(ws.scenario?.base_scenario_id ?? ws.scenarioId);
  if (!ws.scenarios.length && !m.isLoading) return <EmptyState title="No scenarios yet" description="Create your first scenario to start planning." action={<Button asChild><Link to="/scenarios">Go to Scenarios</Link></Button>} />;
  if (m.error) return <ErrorBanner error={m.error} />;
  if (m.isLoading || !m.result) return <LoadingBlock />;
  const r = m.result, b = base.result ?? r;
  const ic = investedCapital(r), bic = investedCapital(b);
  const hasBase = !!ws.scenario?.base_scenario_id;
  const d = (a: number, c: number) => (hasBase ? variance(a, c).pct : null);
  const fy = ws.company.fiscal_year_start;
  const series = r.periods.map((p, i) => ({
    name: periodLabel(p.period, fy),
    revenue: p.revenue, baseRevenue: b.periods[i]?.revenue,
    materials: p.materials, baseMaterials: b.periods[i]?.materials,
    pv: p.constraintHours ? p.throughput / p.constraintHours : 0,
    basePv: b.periods[i]?.constraintHours ? b.periods[i].throughput / b.periods[i].constraintHours : 0,
  }));

  return (
    <div>
      <PageHeader title="Dashboard" description={`${ws.scenario?.name ?? ""} · ${ws.scenario?.version_type ?? ""}${hasBase ? " compared with its base case" : ""}`}
        actions={<>
          {ws.can("edit") && <Button asChild size="sm"><Link to="/scenarios" search={{ create: true }}><Plus className="size-4" />Create scenario</Link></Button>}
          <Button asChild size="sm" variant="outline"><Link to="/scenarios/compare"><GitCompare className="size-4" />Compare scenarios</Link></Button>
          <Button asChild size="sm" variant="outline"><Link to="/profit-velocity"><Play className="size-4" />Run simulation</Link></Button>
        </>} />
      {r.overCapacity && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-warning bg-warning-soft px-4 py-3 text-sm">
          <AlertTriangle className="size-4 text-warning" />
          The plan exceeds {m.constraint?.name ?? "constraint"} capacity in some months ({num(r.totals.utilization * 100, 1)}% annual load).
          <Link to="/profit-velocity" className="ml-auto font-medium text-primary hover:underline">See optimal mix</Link>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Revenue" value={money(r.totals.revenue, true)} delta={d(r.totals.revenue, b.totals.revenue)} hint={KPI_DEFS.REV} />
        <Kpi label="Throughput" value={money(r.totals.throughput, true)} delta={d(r.totals.throughput, b.totals.throughput)} hint={KPI_DEFS.T} />
        <Kpi label="Contribution margin" value={money(r.totals.cm, true)} delta={d(r.totals.cm, b.totals.cm)} hint={KPI_DEFS.CM} />
        <Kpi label="Profit Velocity Score" value={num(r.totals.velocityScore, 0)} delta={d(r.totals.velocityScore, b.totals.velocityScore)} hint={`Throughput per constraint-hour of the whole mix vs. the best single product. ${KPI_DEFS.SCORE}`} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="Operating profit" value={money(r.totals.profit, true)} delta={d(r.totals.profit, b.totals.profit)} hint={KPI_DEFS.PROFIT} />
        <Kpi label="Avg PV / constraint-hr" value={money(r.totals.avgPV)} delta={d(r.totals.avgPV, b.totals.avgPV)} hint={KPI_DEFS.PV} />
        <Kpi label="Constraint utilisation" value={`${num(r.totals.utilization * 100, 1)}%`} hint={KPI_DEFS.CAP} />
        <Kpi label="Avg invested capital" value={money(ic.averageInvestedCapital, true)} delta={d(ic.averageInvestedCapital, bic.averageInvestedCapital)} hint="Receivables + inventory − payables + net fixed assets, averaged over 12 months." />
        <Kpi label="ROIC" value={`${num(ic.roic * 100, 1)}%`} hint="Annual operating profit after tax ÷ average invested capital." />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Revenue trend" hint="Monthly revenue for the selected scenario vs. its base.">
          <div className="h-64"><ResponsiveContainer>
            <AreaChart data={series}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} tickFormatter={(v) => money(v, true)} width={60} />
              <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
              <Area dataKey="revenue" name="Scenario" stroke="var(--color-chart-1)" fill="var(--color-chart-1)" fillOpacity={0.15} />
              {hasBase && <Line dataKey="baseRevenue" name="Base" stroke="var(--color-muted-foreground)" strokeDasharray="4 4" dot={false} />}
            </AreaChart></ResponsiveContainer></div>
        </Panel>
        <Panel title="Material cost trend" hint="Monthly material cost including price drivers, inflation and FX.">
          <div className="h-64"><ResponsiveContainer>
            <LineChart data={series}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} tickFormatter={(v) => money(v, true)} width={60} />
              <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
              <Line dataKey="materials" name="Scenario" stroke="var(--color-chart-4)" strokeWidth={2} dot={false} />
              {hasBase && <Line dataKey="baseMaterials" name="Base" stroke="var(--color-muted-foreground)" strokeDasharray="4 4" dot={false} />}
            </LineChart></ResponsiveContainer></div>
        </Panel>
        <Panel title="Velocity trend" hint="Throughput per constraint-hour of the monthly mix." className="lg:col-span-2">
          <div className="h-56"><ResponsiveContainer>
            <LineChart data={series}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} tickFormatter={(v) => money(v)} width={60} />
              <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
              <Line dataKey="pv" name="Scenario PV" stroke="var(--color-chart-2)" strokeWidth={2} dot={false} />
              {hasBase && <Line dataKey="basePv" name="Base PV" stroke="var(--color-muted-foreground)" strokeDasharray="4 4" dot={false} />}
            </LineChart></ResponsiveContainer></div>
        </Panel>
      </div>
    </div>
  );
}
