import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { ChevronRight, Download } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { useModel } from "@/lib/data";
import { buildStatements, variance, type StatementLine, type EngineResult } from "@/lib/engine";
import { PageHeader, GridTable, Th, Td, LoadingBlock, ErrorBanner, Delta } from "@/components/kit";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { money, periodLabel } from "@/lib/format";
import { exportCSV, exportXLSX } from "@/lib/export";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/financials")({
  head: () => ({ meta: [{ title: "Financial Statements — AndaFlow" }, { name: "description", content: "Driver-based P&L and invested capital." }, { property: "og:title", content: "Financial Statements — AndaFlow" }, { property: "og:description", content: "Driver-based P&L and invested capital." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Financials,
});

type St = "pnl" | "invested";
const ST_LABEL: Record<St, string> = { pnl: "P&L", invested: "Invested Capital" };

function Financials() {
  const ws = useWorkspace();
  const [st, setSt] = useState<St>("pnl");
  const [view, setView] = useState<"monthly" | "variance">("monthly");
  const defaultCmp = ws.scenario?.base_scenario_id ?? ws.scenarios.find((s) => s.version_type === "Budget")?.id ?? ws.scenarioId;
  const [cmpId, setCmpId] = useState<string>("");
  const cmp = cmpId || defaultCmp;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const m = useModel(ws.scenarioId);
  const c = useModel(cmp);
  if (m.error) return <ErrorBanner error={m.error} />;
  if (!m.result || !c.result) return <LoadingBlock />;
  const s = buildStatements(m.result);
  const sc = buildStatements(c.result);
  const lines = s[st];
  const fy = ws.company.fiscal_year_start;
  const months = Array.from({ length: 12 }, (_, i) => periodLabel(i + 1, fy));

  const rowsFor = (stt: St, src: { pnl: StatementLine[]; invested: StatementLine[] } = s) => src[stt].map((l) => Object.fromEntries([["Line", l.label], ...l.values.map((v, i) => [months[i], Math.round(v)]), ["FY", Math.round(l.total)]]));

  return (
    <div>
      <PageHeader title="Financial Statements" description={`Derived from "${ws.scenario?.name}" drivers — any driver change recalculates these.`}
        actions={<>
          <Button size="sm" variant="outline" onClick={() => exportCSV(rowsFor(st), `${ws.scenario?.name}-${st}`)}><Download className="size-4" />CSV</Button>
          <Button size="sm" variant="outline" onClick={() => exportXLSX({ "P&L": rowsFor("pnl"), "Invested Capital": rowsFor("invested") }, `${ws.scenario?.name}-statements`)}><Download className="size-4" />Excel</Button>
        </>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={st} onValueChange={(v) => setSt(v as St)}><TabsList>{(Object.keys(ST_LABEL) as St[]).map((k) => <TabsTrigger key={k} value={k}>{ST_LABEL[k]}</TabsTrigger>)}</TabsList></Tabs>
        <Tabs value={view} onValueChange={(v) => setView(v as "monthly" | "variance")}><TabsList><TabsTrigger value="monthly">Monthly</TabsTrigger><TabsTrigger value="variance">Variance</TabsTrigger></TabsList></Tabs>
        {view === "variance" && (
          <Select value={cmp} onValueChange={setCmpId}><SelectTrigger className="h-9 w-56" aria-label="Compare against"><SelectValue /></SelectTrigger>
            <SelectContent>{ws.scenarios.map((x) => <SelectItem key={x.id} value={x.id}>vs {x.name}</SelectItem>)}</SelectContent></Select>)}
      </div>
      <GridTable>
        <thead><tr><Th className="sticky left-0 z-10 min-w-64">Line item</Th>
          {view === "monthly" ? <>{months.map((mm) => <Th key={mm} right>{mm}</Th>)}<Th right>FY</Th></> :
            <><Th right>Scenario</Th><Th right>Comparison</Th><Th right>Δ</Th><Th right>Δ %</Th></>}</tr></thead>
        <tbody>{lines.map((l) => {
          const cl = sc[st].find((x) => x.key === l.key)!;
          const va = variance(l.total, cl.total);
          const invert = l.total < 0 || ["opex", "materials", "freight", "labor", "ap"].includes(l.key);
          return (
            <Fragment key={l.key}>
              <tr className={cn(l.bold && "bg-surface font-semibold")}>
                <Td className="sticky left-0 bg-inherit">
                  {l.drill && st === "pnl" ? (
                    <button className="inline-flex items-center gap-1 hover:text-primary" aria-expanded={!!open[l.key]} onClick={() => setOpen({ ...open, [l.key]: !open[l.key] })}>
                      <ChevronRight className={cn("size-3.5 transition-transform", open[l.key] && "rotate-90")} />{l.label}</button>) : <span className="pl-5">{l.label}</span>}
                </Td>
                {view === "monthly" ? <>{l.values.map((v, i) => <Td key={i} right className={cn(v < 0 && "text-muted-foreground")}>{money(v)}</Td>)}<Td right className="font-semibold">{money(l.total)}</Td></> :
                  <><Td right>{money(l.total)}</Td><Td right>{money(cl.total)}</Td><Td right><Delta value={va.abs} suffix="" invert={invert && l.total < 0 ? false : invert} /></Td><Td right><Delta value={va.pct} invert={invert && l.total < 0 ? false : invert} /></Td></>}
              </tr>
              {open[l.key] && st === "pnl" && <Drill line={l} r={m.result!} c={c.result!} view={view} />}
            </Fragment>);
        })}</tbody>
      </GridTable>
      <p className="mt-3 text-xs text-muted-foreground">{st === "invested" ? <>Invested capital = receivables + inventory − payables + net fixed assets, using the scenario's DSO {m.result.wc.dso} / DIO {m.result.wc.dio} / DPO {m.result.wc.dpo} days. ROIC (after 25% tax): <span className="font-semibold text-foreground">{(s.roic * 100).toFixed(1)}%</span> vs {(sc.roic * 100).toFixed(1)}% comparison. FY column shows year-end balance.</> : <>Assumptions: D&A 8% of operating expense, tax 25%.</>}</p>
    </div>
  );
}

function Drill({ line, r, c, view }: { line: StatementLine; r: EngineResult; c: EngineResult; view: string }) {
  const ws = useWorkspace();
  if (line.drill === "materials") {
    const mats = ws.scenarios.length ? r.products : [];
    return <>{mats.map((p) => {
      const val = -(p.materialCost * p.annualVolume);
      const cp = c.products.find((x) => x.id === p.id);
      const cv = cp ? -(cp.materialCost * cp.annualVolume) : 0;
      return <DrillRow key={p.id} label={`${p.sku} · ${p.name}`} value={val} cmp={cv} view={view} />;
    })}</>;
  }
  return <>{r.products.map((p) => {
    const cp = c.products.find((x) => x.id === p.id);
    const val = line.key === "revenue" ? p.annualRevenue : p.annualThroughput;
    const cv = cp ? (line.key === "revenue" ? cp.annualRevenue : cp.annualThroughput) : 0;
    return <DrillRow key={p.id} label={`${p.sku} · ${p.name}`} value={val} cmp={cv} view={view} />;
  })}</>;
}

function DrillRow({ label, value, cmp, view }: { label: string; value: number; cmp: number; view: string }) {
  const va = variance(value, cmp);
  return (
    <tr className="text-muted-foreground">
      <Td className="sticky left-0 bg-card pl-10 text-xs">{label}</Td>
      {view === "monthly" ? <><Td colSpan={12} /><Td right className="text-xs">{money(value)}</Td></> :
        <><Td right className="text-xs">{money(value)}</Td><Td right className="text-xs">{money(cmp)}</Td><Td right className="text-xs"><Delta value={va.abs} suffix="" /></Td><Td right className="text-xs"><Delta value={va.pct} /></Td></>}
    </tr>
  );
}
