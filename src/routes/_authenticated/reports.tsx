import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FileBarChart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useWorkspace } from "@/components/workspace";
import { loadFinanceMany, lineOf, type Finance } from "@/lib/finance-data";
import { periodsQ, periodLabelOf } from "@/lib/project";
import { PageHeader, Panel, LoadingBlock, ErrorBanner, KPI_DEFS, EmptyState } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { money } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Reports & Analytics — AndaFlow" }, { name: "description", content: "Profit bridge, variance, trends and throughput by product on the forecast." }, { property: "og:title", content: "Reports & Analytics — AndaFlow" }, { property: "og:description", content: "Profit bridge, variance, trends and throughput by product on the forecast." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Reports,
});
const tick = { fontSize: 11, fill: "var(--color-muted-foreground)" };
const COLORS = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)"];

/** Sums P&L lines over forecast months [from, to] (0-based, inclusive). Costs returned positive. */
export function sliceTotals(f: Finance, from: number, to: number) {
  const s = (k: string) => lineOf(f, k).slice(from, to + 1).reduce((a, v) => a + v, 0);
  return { revenue: s("revenue"), materials: -s("direct_cost"), throughput: s("throughput"), opex: -s("opex"), profit: s("operating_profit"), ic: f.invested.find((l) => l.key === "ic")?.values[to] ?? 0 };
}

type ReportKind = "all" | "bridge" | "variance" | "trend" | "tp";
const KINDS: Record<ReportKind, string> = { all: "All reports", bridge: "Profit bridge", variance: "Variance vs comparison", trend: "Profit trend (multi-scenario)", tp: "Throughput by product" };

function Reports() {
  const ws = useWorkspace();
  const periods = useQuery(periodsQ);
  const fc = (periods.data ?? []).filter((p) => p.kind === "forecast");
  const [baseId, setBaseId] = useState("");
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(-1);
  const [kind, setKind] = useState<ReportKind>("all");
  const [gen, setGen] = useState<{ base: string; from: number; to: number; kind: ReportKind } | null>(null);
  const toV = to < 0 ? Math.max(0, fc.length - 1) : to;
  const draftBase = baseId || ws.scenario?.base_scenario_id || ws.scenarios[0]?.id || "";
  const base = gen?.base ?? draftBase;
  const ids = Array.from(new Set([ws.scenarioId, base, ...ws.scenarios.slice(0, 4).map((s) => s.id)])).filter(Boolean);
  const q = useQuery({ queryKey: ["reports-finance", ids], queryFn: () => loadFinanceMany(ids), enabled: !!ws.scenarioId && !!gen });
  const err = q.error ?? periods.error;
  if (err) return <ErrorBanner error={err} />;
  const options = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Select value={kind} onValueChange={(v) => setKind(v as ReportKind)}><SelectTrigger className="w-56" aria-label="Report"><SelectValue /></SelectTrigger>
        <SelectContent>{(Object.keys(KINDS) as ReportKind[]).map((k) => <SelectItem key={k} value={k}>{KINDS[k]}</SelectItem>)}</SelectContent></Select>
      <Select value={draftBase} onValueChange={setBaseId}><SelectTrigger className="w-56" aria-label="Comparison scenario"><SelectValue /></SelectTrigger>
        <SelectContent>{ws.scenarios.map((x) => <SelectItem key={x.id} value={x.id}>vs {x.name}</SelectItem>)}</SelectContent></Select>
      <Select value={String(from)} onValueChange={(v) => { const n = Number(v); setFrom(n); if (n > toV) setTo(n); }}><SelectTrigger className="w-36" aria-label="From period"><SelectValue /></SelectTrigger>
        <SelectContent>{fc.map((p, i) => <SelectItem key={p.id} value={String(i)}>From {periodLabelOf(p)}</SelectItem>)}</SelectContent></Select>
      <Select value={String(toV)} onValueChange={(v) => { const n = Number(v); setTo(n); if (n < from) setFrom(n); }}><SelectTrigger className="w-36" aria-label="To period"><SelectValue /></SelectTrigger>
        <SelectContent>{fc.map((p, i) => <SelectItem key={p.id} value={String(i)}>To {periodLabelOf(p)}</SelectItem>)}</SelectContent></Select>
      <Button onClick={() => setGen({ base: draftBase, from, to: toV, kind })} disabled={!fc.length}><FileBarChart className="size-4" />Generate Report</Button>
    </div>);
  if (!gen) return <div><PageHeader title="Reports & Analytics" description="Choose a report and click Generate Report." />{options}<EmptyState title="No report generated" description={fc.length ? "Reports are produced on demand." : "Run Project Setup to create forecast periods first."} /></div>;
  if (!q.data) return <div><PageHeader title="Reports & Analytics" />{options}<LoadingBlock /></div>;
  const r = q.data[ws.scenarioId], b = q.data[base];
  const show = (k: ReportKind) => gen.kind === "all" || gen.kind === k;
  const s = sliceTotals(r, gen.from, gen.to), bs = sliceTotals(b, gen.from, gen.to);

  const steps = [
    { name: "Base profit", value: bs.profit, total: true },
    { name: "Revenue", value: s.revenue - bs.revenue },
    { name: "Materials", value: -(s.materials - bs.materials) },
    { name: "Opex", value: -(s.opex - bs.opex) },
  ];
  let run = 0;
  const wf = steps.map((st) => {
    if (st.total) { run = st.value; return { name: st.name, base: 0, val: st.value, kind: "total" }; }
    const start = run; run += st.value;
    return { name: st.name, base: Math.min(start, run), val: Math.abs(st.value), kind: st.value >= 0 ? "up" : "down" };
  });
  wf.push({ name: "Scenario profit", base: 0, val: s.profit, kind: "total" });

  const variance = [
    { name: "Revenue", scenario: s.revenue, base: bs.revenue },
    { name: "Throughput", scenario: s.throughput, base: bs.throughput },
    { name: "Opex", scenario: s.opex, base: bs.opex },
    { name: "Op. profit", scenario: s.profit, base: bs.profit },
    { name: "Invested capital", scenario: s.ic, base: bs.ic },
  ];
  const multi = ids.slice(0, 4);
  const name = (id: string) => ws.scenarios.find((x) => x.id === id)?.name ?? "";
  const trend = Array.from({ length: gen.to - gen.from + 1 }, (_, i) => {
    const t = gen.from + i;
    return Object.fromEntries([["name", fc[t] ? periodLabelOf(fc[t]) : String(t + 1)], ...multi.map((id) => [id, lineOf(q.data[id], "operating_profit")[t] ?? 0])]);
  });
  const tpOf = (f: Finance, id: string) => { const p = f.products.find((x) => x.id === id); if (!p) return 0; let a = 0; for (let t = gen.from; t <= gen.to; t++) a += (p.volume[t] ?? 0) * ((p.price[t] ?? 0) - (p.materialCost[t] ?? 0)); return a; };
  const tpByProduct = r.products.map((p) => ({ name: p.sku, tp: tpOf(r, p.id), base: tpOf(b, p.id) })).sort((a, c) => c.tp - a.tp);

  return (
    <div>
      <PageHeader title="Reports & Analytics" description={`${ws.scenario?.name} vs ${name(base)} · ${fc[gen.from] ? periodLabelOf(fc[gen.from]) : ""} – ${fc[gen.to] ? periodLabelOf(fc[gen.to]) : ""}`} />
      {options}
      <div className="grid gap-4 lg:grid-cols-2">
        {show("bridge") && <Panel title="Profit bridge" hint="Base → scenario operating profit, split by driver.">
          <div className="h-72"><ResponsiveContainer><BarChart data={wf}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} interval={0} /><YAxis tick={tick} tickFormatter={(v) => money(v, true)} width={60} />
            <Tooltip formatter={(v: number, n) => (n === "base" ? null : money(v))} />
            <Bar dataKey="base" stackId="a" fill="transparent" />
            <Bar dataKey="val" stackId="a">{wf.map((w, i) => <Cell key={i} fill={w.kind === "total" ? "var(--color-chart-1)" : w.kind === "up" ? "var(--color-positive)" : "var(--color-negative)"} />)}</Bar>
          </BarChart></ResponsiveContainer></div>
        </Panel>}
        {show("variance") && <Panel title="Variance vs comparison" hint="Invested capital is the closing balance of the selected range.">
          <div className="h-72"><ResponsiveContainer><BarChart data={variance}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} tickFormatter={(v) => money(v, true)} width={60} />
            <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="base" name={name(base)} fill="var(--color-muted-foreground)" /><Bar dataKey="scenario" name={ws.scenario?.name} fill="var(--color-chart-1)" />
          </BarChart></ResponsiveContainer></div>
        </Panel>}
        {show("trend") && <Panel title="Operating profit trend · multi-scenario">
          <div className="h-72"><ResponsiveContainer><LineChart data={trend}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} tickFormatter={(v) => money(v, true)} width={60} />
            <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            {multi.map((id, i) => <Line key={id} dataKey={id} name={name(id)} stroke={COLORS[i]} strokeWidth={2} dot={false} />)}
          </LineChart></ResponsiveContainer></div>
        </Panel>}
        {show("tp") && <Panel title="Throughput by product" hint={KPI_DEFS.T}>
          <div className="h-72"><ResponsiveContainer><BarChart data={tpByProduct} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis type="number" tick={tick} tickFormatter={(v) => money(v, true)} /><YAxis type="category" dataKey="name" tick={tick} width={60} />
            <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="base" name={name(base)} fill="var(--color-muted-foreground)" /><Bar dataKey="tp" name={ws.scenario?.name} fill="var(--color-chart-2)" />
          </BarChart></ResponsiveContainer></div>
        </Panel>}
      </div>
      <Panel title="KPI definitions" className="mt-4">
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          {Object.entries({ "Throughput (T)": KPI_DEFS.T, "Profit Velocity (PV)": KPI_DEFS.PV, "Operating profit": "Throughput − conversion, sales & marketing and G&A costs (each a % of revenue).", "Invested capital": "AR + Inventory + Pre-paid − AP − Other payables + PP&E + Other assets." }).map(([k, v]) => (
            <div key={k} className="rounded-md border p-3"><dt className="font-semibold">{k}</dt><dd className="mt-1 text-muted-foreground">{v}</dd></div>))}
        </dl>
      </Panel>
    </div>
  );
}
