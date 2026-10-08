import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { loadModels } from "@/lib/data";
import { PageHeader, GridTable, Th, Td, LoadingBlock, Delta, ErrorBanner } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { money, num } from "@/lib/format";
import { variance, type EngineResult } from "@/lib/engine";
import { exportCSV } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/scenarios/compare")({
  head: () => ({ meta: [{ title: "Compare scenarios — AndaFlow" }, { name: "description", content: "Side-by-side scenario comparison with variance." }, { property: "og:title", content: "Compare scenarios — AndaFlow" }, { property: "og:description", content: "Side-by-side scenario comparison with variance." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Compare,
});

const METRICS: { key: string; label: string; get: (r: EngineResult) => number; fmt: (n: number) => string; invert?: boolean }[] = [
  { key: "rev", label: "Revenue", get: (r) => r.totals.revenue, fmt: (n) => money(n) },
  { key: "mat", label: "Materials", get: (r) => r.totals.materials, fmt: (n) => money(n), invert: true },
  { key: "t", label: "Throughput", get: (r) => r.totals.throughput, fmt: (n) => money(n) },
  { key: "cm", label: "Contribution margin", get: (r) => r.totals.cm, fmt: (n) => money(n) },
  { key: "oe", label: "Operating expense", get: (r) => r.totals.overhead, fmt: (n) => money(n), invert: true },
  { key: "p", label: "Operating profit", get: (r) => r.totals.profit, fmt: (n) => money(n) },
  { key: "vol", label: "Units", get: (r) => r.totals.volume, fmt: (n) => num(n) },
  { key: "pv", label: "Avg PV / constraint-hr", get: (r) => r.totals.avgPV, fmt: (n) => money(n) },
  { key: "score", label: "Velocity score", get: (r) => r.totals.velocityScore, fmt: (n) => num(n, 1) },
  { key: "util", label: "Constraint utilisation %", get: (r) => r.totals.utilization * 100, fmt: (n) => num(n, 1) },
];

function Compare() {
  const ws = useWorkspace();
  const [ids, setIds] = useState<string[]>(() => ws.scenarios.slice(0, 3).map((s) => s.id));
  const sel = ids.filter((i) => ws.scenarios.some((s) => s.id === i));
  const q = useQuery({ queryKey: ["compare", sel], queryFn: () => loadModels(sel), enabled: sel.length > 0 });
  const toggle = (id: string) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 4 ? cur : [...cur, id]));
  const [baseId, ...others] = sel;
  const name = (id: string) => ws.scenarios.find((s) => s.id === id)?.name ?? "";

  function doExport() {
    if (!q.data) return;
    exportCSV(METRICS.map((m) => Object.fromEntries([["Metric", m.label], ...sel.map((id) => [name(id), Math.round(m.get(q.data[id]) * 100) / 100])])), "scenario-comparison");
  }

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2"><Link to="/scenarios"><ArrowLeft className="size-4" />Scenarios</Link></Button>
      <PageHeader title="Compare scenarios" description="Pick up to 4. The first selected scenario is the reference for variance columns."
        actions={<Button size="sm" variant="outline" onClick={doExport} disabled={!q.data}>Export CSV</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        {ws.scenarios.map((s) => (
          <label key={s.id} className="flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-sm">
            <Checkbox checked={sel.includes(s.id)} onCheckedChange={() => toggle(s.id)} disabled={!sel.includes(s.id) && sel.length >= 4} aria-label={`Include ${s.name}`} />
            {s.name}
          </label>
        ))}
      </div>
      <ErrorBanner error={q.error} />
      {q.isLoading || !q.data ? <LoadingBlock rows={6} /> : (
        <GridTable>
          <thead><tr><Th>Metric</Th><Th right>{name(baseId)}</Th>
            {others.map((id) => [<Th key={id} right>{name(id)}</Th>, <Th key={id + "v"} right>Δ vs ref</Th>, <Th key={id + "p"} right>Δ %</Th>])}</tr></thead>
          <tbody>{METRICS.map((m) => {
            const ref = m.get(q.data[baseId]);
            return (
              <tr key={m.key}><Td className="font-medium">{m.label}</Td><Td right>{m.fmt(ref)}</Td>
                {others.map((id) => { const v = m.get(q.data[id]); const va = variance(v, ref); return [
                  <Td key={id} right>{m.fmt(v)}</Td>,
                  <Td key={id + "v"} right><Delta value={va.abs} suffix="" invert={m.invert} /></Td>,
                  <Td key={id + "p"} right><Delta value={va.pct} invert={m.invert} /></Td>]; })}
              </tr>);
          })}</tbody>
        </GridTable>
      )}
    </div>
  );
}
