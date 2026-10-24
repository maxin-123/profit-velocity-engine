import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { loadFinanceMany, lineOf, type Finance } from "@/lib/finance-data";
import { sum } from "@/lib/finance";
import { PageHeader, GridTable, Th, Td, LoadingBlock, Delta, ErrorBanner } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { money } from "@/lib/format";
import { variance } from "@/lib/engine";
import { exportCSV } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/scenarios/compare")({
  head: () => ({ meta: [{ title: "Compare scenarios — AndaFlow" }, { name: "description", content: "Side-by-side scenario comparison of P&L, invested capital and ROIC." }, { property: "og:title", content: "Compare scenarios — AndaFlow" }, { property: "og:description", content: "Side-by-side scenario comparison of P&L, invested capital and ROIC." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Compare,
});

const tot = (f: Finance, k: string) => sum(lineOf(f, k));
const METRICS: { key: string; label: string; get: (f: Finance) => number; fmt: (n: number) => string; invert?: boolean }[] = [
  { key: "rev", label: "Revenue", get: (f) => f.totals.revenue, fmt: (n) => money(n) },
  { key: "dc", label: "Direct cost (materials)", get: (f) => -tot(f, "direct_cost"), fmt: (n) => money(n), invert: true },
  { key: "t", label: "Total throughput", get: (f) => f.totals.throughput, fmt: (n) => money(n) },
  { key: "oe", label: "Operating expenses", get: (f) => -tot(f, "opex"), fmt: (n) => money(n), invert: true },
  { key: "p", label: "Operating profit", get: (f) => f.totals.operatingProfit, fmt: (n) => money(n) },
  { key: "aic", label: "Average invested capital", get: (f) => f.totals.avgIC, fmt: (n) => money(n), invert: true },
  { key: "cic", label: "Closing invested capital", get: (f) => f.totals.closingIC, fmt: (n) => money(n), invert: true },
  { key: "roic", label: "ROIC % (annualised)", get: (f) => f.totals.roic * 100, fmt: (n) => `${n.toFixed(1)}%` },
];

function Compare() {
  const ws = useWorkspace();
  const [picked, setIds] = useState<string[] | null>(null);
  const ids = picked ?? ws.scenarios.slice(0, 3).map((s) => s.id);
  const sel = ids.filter((i) => ws.scenarios.some((s) => s.id === i));
  const q = useQuery({ queryKey: ["compare-finance", sel], queryFn: () => loadFinanceMany(sel), enabled: sel.length > 0 });
  const toggle = (id: string) => setIds((c) => { const cur = c ?? ids; return cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 4 ? cur : [...cur, id]; });
  const [baseId, ...others] = sel;
  const name = (id: string) => ws.scenarios.find((s) => s.id === id)?.name ?? "";

  function doExport() {
    if (!q.data) return;
    exportCSV(METRICS.map((m) => Object.fromEntries([["Metric", m.label], ...sel.map((id) => [name(id), Math.round(m.get(q.data[id]) * 100) / 100])])), "scenario-comparison");
  }

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2"><Link to="/scenarios"><ArrowLeft className="size-4" />Scenarios</Link></Button>
      <PageHeader title="Compare scenarios" description="Forecast-horizon totals, same calculation as Financial Statements. Pick up to 4; the first is the reference."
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
      {!sel.length ? null : q.isLoading || !q.data ? <LoadingBlock rows={6} /> : (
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
