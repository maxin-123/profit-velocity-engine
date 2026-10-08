import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useWorkspace } from "@/components/workspace";
import { loadModels } from "@/lib/data";
import { PageHeader, Panel, LoadingBlock, ErrorBanner, KPI_DEFS } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { money, periodLabel } from "@/lib/format";
import type { EngineResult } from "@/lib/engine";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Reports & Analytics — AndaFlow" }, { name: "description", content: "Profit bridge, variance, trends and CM by product." }, { property: "og:title", content: "Reports & Analytics — AndaFlow" }, { property: "og:description", content: "Profit bridge, variance, trends and CM by product." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Reports,
});
const tick = { fontSize: 11, fill: "var(--color-muted-foreground)" };
const COLORS = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)"];

function sliceTotals(r: EngineResult, from: number, to: number, productId: string) {
  const ps = r.periods.filter((p) => p.period >= from && p.period <= to);
  const sum = (k: "revenue" | "materials" | "freightCommission" | "throughput" | "overhead" | "profit") => ps.reduce((a, p) => a + p[k], 0);
  const frac = ps.length / 12;
  if (productId !== "all") {
    const p = r.products.find((x) => x.id === productId);
    return { revenue: (p?.annualRevenue ?? 0) * frac, throughput: (p?.annualThroughput ?? 0) * frac, materials: (p ? p.materialCost * p.annualVolume : 0) * frac, overhead: 0, profit: (p?.annualThroughput ?? 0) * frac, fc: 0 };
  }
  return { revenue: sum("revenue"), throughput: sum("throughput"), materials: sum("materials"), overhead: sum("overhead"), profit: sum("profit"), fc: sum("freightCommission") };
}

function Reports() {
  const ws = useWorkspace();
  const [baseId, setBaseId] = useState("");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(12);
  const [product, setProduct] = useState("all");
  const base = baseId || ws.scenario?.base_scenario_id || ws.scenarios[0]?.id || "";
  const ids = Array.from(new Set([ws.scenarioId, base, ...ws.scenarios.slice(0, 4).map((s) => s.id)])).filter(Boolean);
  const q = useQuery({ queryKey: ["reports", ids], queryFn: () => loadModels(ids), enabled: !!ws.scenarioId });
  if (q.error) return <ErrorBanner error={q.error} />;
  if (!q.data) return <LoadingBlock />;
  const r = q.data[ws.scenarioId], b = q.data[base];
  const fy = ws.company.fiscal_year_start;
  const s = sliceTotals(r, from, to, product), bs = sliceTotals(b, from, to, product);

  // Waterfall: base profit → price/volume (revenue Δ) → materials Δ → other TVC Δ → opex Δ → scenario profit
  const steps = [
    { name: "Base profit", value: bs.profit, total: true },
    { name: "Revenue", value: s.revenue - bs.revenue },
    { name: "Materials", value: -(s.materials - bs.materials) },
    { name: "Freight/comm.", value: -(s.fc - bs.fc) },
    { name: "Opex", value: -(s.overhead - bs.overhead) },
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
    { name: "Materials", scenario: s.materials, base: bs.materials },
    { name: "Profit", scenario: s.profit, base: bs.profit },
  ];
  const multi = ids.slice(0, 4);
  const name = (id: string) => ws.scenarios.find((x) => x.id === id)?.name ?? "";
  const trend = Array.from({ length: to - from + 1 }, (_, i) => {
    const p = from + i;
    return Object.fromEntries([["name", periodLabel(p, fy)], ...multi.map((id) => [id, q.data[id].periods[p - 1].profit])]);
  });
  const cmByProduct = [...r.products].sort((a, c) => c.annualCM - a.annualCM).map((p) => ({ name: p.sku, cm: p.annualCM, base: b.products.find((x) => x.id === p.id)?.annualCM ?? 0 }));

  return (
    <div>
      <PageHeader title="Reports & Analytics" description={`${ws.scenario?.name} vs ${name(base)}`} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Select value={base} onValueChange={setBaseId}><SelectTrigger className="w-56" aria-label="Comparison scenario"><SelectValue /></SelectTrigger>
          <SelectContent>{ws.scenarios.map((x) => <SelectItem key={x.id} value={x.id}>vs {x.name}</SelectItem>)}</SelectContent></Select>
        <Select value={String(from)} onValueChange={(v) => { const n = Number(v); setFrom(n); if (n > to) setTo(n); }}><SelectTrigger className="w-28" aria-label="From period"><SelectValue /></SelectTrigger>
          <SelectContent>{Array.from({ length: 12 }, (_, i) => <SelectItem key={i} value={String(i + 1)}>From {periodLabel(i + 1, fy)}</SelectItem>)}</SelectContent></Select>
        <Select value={String(to)} onValueChange={(v) => { const n = Number(v); setTo(n); if (n < from) setFrom(n); }}><SelectTrigger className="w-28" aria-label="To period"><SelectValue /></SelectTrigger>
          <SelectContent>{Array.from({ length: 12 }, (_, i) => <SelectItem key={i} value={String(i + 1)}>To {periodLabel(i + 1, fy)}</SelectItem>)}</SelectContent></Select>
        <Select value={product} onValueChange={setProduct}><SelectTrigger className="w-48" aria-label="Product filter"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All products</SelectItem>{r.products.map((p) => <SelectItem key={p.id} value={p.id}>{p.sku} · {p.name}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Profit bridge" hint="Base → scenario operating profit, split by driver.">
          <div className="h-72"><ResponsiveContainer><BarChart data={wf}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} interval={0} /><YAxis tick={tick} tickFormatter={(v) => money(v, true)} width={60} />
            <Tooltip formatter={(v: number, n) => (n === "base" ? null : money(v))} />
            <Bar dataKey="base" stackId="a" fill="transparent" />
            <Bar dataKey="val" stackId="a">{wf.map((w, i) => <Cell key={i} fill={w.kind === "total" ? "var(--color-chart-1)" : w.kind === "up" ? "var(--color-positive)" : "var(--color-negative)"} />)}</Bar>
          </BarChart></ResponsiveContainer></div>
        </Panel>
        <Panel title="Variance vs comparison">
          <div className="h-72"><ResponsiveContainer><BarChart data={variance}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} tickFormatter={(v) => money(v, true)} width={60} />
            <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="base" name={name(base)} fill="var(--color-muted-foreground)" /><Bar dataKey="scenario" name={ws.scenario?.name} fill="var(--color-chart-1)" />
          </BarChart></ResponsiveContainer></div>
        </Panel>
        <Panel title="Profit trend · multi-scenario">
          <div className="h-72"><ResponsiveContainer><LineChart data={trend}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} tickFormatter={(v) => money(v, true)} width={60} />
            <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            {multi.map((id, i) => <Line key={id} dataKey={id} name={name(id)} stroke={COLORS[i]} strokeWidth={2} dot={false} />)}
          </LineChart></ResponsiveContainer></div>
        </Panel>
        <Panel title="Contribution margin by product" hint={KPI_DEFS.CM}>
          <div className="h-72"><ResponsiveContainer><BarChart data={cmByProduct} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis type="number" tick={tick} tickFormatter={(v) => money(v, true)} /><YAxis type="category" dataKey="name" tick={tick} width={60} />
            <Tooltip formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="base" name={name(base)} fill="var(--color-muted-foreground)" /><Bar dataKey="cm" name={ws.scenario?.name} fill="var(--color-chart-2)" />
          </BarChart></ResponsiveContainer></div>
        </Panel>
      </div>
      <Panel title="KPI definitions" className="mt-4">
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          {Object.entries({ "Throughput (T)": KPI_DEFS.T, "Contribution margin (CM)": KPI_DEFS.CM, "Profit Velocity (PV)": KPI_DEFS.PV, "Velocity Score": KPI_DEFS.SCORE, "Total period profit": KPI_DEFS.PROFIT, "Constraint capacity": KPI_DEFS.CAP }).map(([k, v]) => (
            <div key={k} className="rounded-md border p-3"><dt className="font-semibold">{k}</dt><dd className="mt-1 text-muted-foreground">{v}</dd></div>))}
        </dl>
      </Panel>
    </div>
  );
}
