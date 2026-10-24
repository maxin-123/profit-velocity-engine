import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileBarChart, Upload } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { useFinance } from "@/lib/finance-data";
import { settingsQ, periodsQ, periodLabelOf } from "@/lib/project";
import { rollUp, type ReviewFrequency } from "@/lib/periods";
import { variance } from "@/lib/engine";
import type { Line } from "@/lib/finance";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, GridTable, Th, Td, LoadingBlock, ErrorBanner, Delta, Panel, EmptyState } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { money } from "@/lib/format";
import { exportPDF, exportXLSX, type Row } from "@/lib/export";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/financials")({
  head: () => ({ meta: [{ title: "Financial Statements — AndaFlow" }, { name: "description", content: "Driver-based P&L and invested capital forecast." }, { property: "og:title", content: "Financial Statements — AndaFlow" }, { property: "og:description", content: "Driver-based P&L and invested capital forecast." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Financials,
});

type St = "pnl" | "invested";
const PRIOR_LINES = [["revenue", "Revenues"], ["direct_cost", "Direct cost (materials)"], ["conversion_cost", "Conversion cost"], ["sales_marketing", "Sales & marketing"], ["general_admin", "General & admin"], ["ppe", "PP&E (closing)"], ["other_assets", "Other assets (closing)"]] as const;

function Financials() {
  const ws = useWorkspace();
  const settings = useQuery(settingsQ);
  const [st, setSt] = useState<St>("pnl");
  const [view, setView] = useState<"periods" | "variance">("periods");
  const defaultCmp = ws.scenario?.base_scenario_id ?? ws.scenarios.find((s) => s.id !== ws.scenarioId)?.id ?? ws.scenarioId;
  const [cmpId, setCmpId] = useState("");
  const [gen, setGen] = useState<{ st: St; view: "periods" | "variance"; cmp: string } | null>(null);
  const cmp = cmpId || defaultCmp;
  const m = useFinance(gen ? ws.scenarioId : undefined);
  const c = useFinance(gen?.view === "variance" ? gen.cmp : undefined);
  const freq = (settings.data?.review_frequency ?? "Monthly") as ReviewFrequency;

  const options = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Select value={st} onValueChange={(v) => setSt(v as St)}><SelectTrigger className="h-9 w-48" aria-label="Statement"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="pnl">P&L</SelectItem><SelectItem value="invested">Invested Capital</SelectItem></SelectContent></Select>
      <Select value={view} onValueChange={(v) => setView(v as "periods" | "variance")}><SelectTrigger className="h-9 w-40" aria-label="View"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="periods">{freq} view</SelectItem><SelectItem value="variance">Variance</SelectItem></SelectContent></Select>
      {view === "variance" && <Select value={cmp} onValueChange={setCmpId}><SelectTrigger className="h-9 w-56" aria-label="Compare against"><SelectValue /></SelectTrigger>
        <SelectContent>{ws.scenarios.map((x) => <SelectItem key={x.id} value={x.id}>vs {x.name}</SelectItem>)}</SelectContent></Select>}
      <Button onClick={() => setGen({ st, view, cmp })}><FileBarChart className="size-4" />Generate Report</Button>
    </div>);

  const header = (actions?: React.ReactNode) => <PageHeader title="Financial Statements" description={`P&L and Invested Capital for "${ws.scenario?.name}" · ${freq} review`} actions={<>{ws.can("edit") && <PriorFinancials />}{actions}</>} />;
  if (!gen) return <div>{header()}{options}<EmptyState title="No report generated" description="Choose a statement and click Generate Report." /></div>;
  if (m.error || c.error) return <ErrorBanner error={m.error ?? c.error} />;
  if (!m.finance || (gen.view === "variance" && !c.finance)) return <div>{header()}{options}<LoadingBlock /></div>;
  const f = m.finance;
  const lines = gen.st === "pnl" ? f.pnl : f.invested;
  const months = f.forecast.map((p) => ({ year: p.year, month: p.month }));
  const roll = (l: Line) => rollUp(months, l.values, freq, l.stock ? "stock" : "flow");
  const labels = lines[0] ? roll(lines[0]).map((x) => x.label) : [];
  const total = (l: Line) => (l.stock ? l.values[l.values.length - 1] ?? 0 : l.values.reduce((a, b) => a + b, 0));
  const cl = (key: string) => (gen.st === "pnl" ? c.finance?.pnl : c.finance?.invested)?.find((x) => x.key === key);
  const rows = (): Row[] => lines.map((l) => Object.fromEntries([["Line", l.label], ...roll(l).map((x) => [x.label, Math.round(x.value)]), [l.stock ? "Closing" : "Total", Math.round(total(l))]]));
  const title = `${gen.st === "pnl" ? "P&L" : "Invested Capital"} · ${ws.scenario?.name}`;

  return (
    <div>
      {header(<>
        <Button size="sm" variant="outline" onClick={() => exportPDF(title, [{ rows: rows() }], title)}><Download className="size-4" />PDF</Button>
        <Button size="sm" variant="outline" onClick={() => exportXLSX({ "P&L": f.pnl.map((l) => Object.fromEntries([["Line", l.label], ...roll(l).map((x) => [x.label, Math.round(x.value)])])), "Invested Capital": f.invested.map((l) => Object.fromEntries([["Line", l.label], ...roll(l).map((x) => [x.label, Math.round(x.value)])])) }, `${ws.scenario?.name}-statements`)}><Download className="size-4" />Excel</Button>
      </>)}
      {options}
      <GridTable>
        <thead><tr><Th className="sticky left-0 z-10 min-w-56">Line item</Th>
          {gen.view === "periods" ? <>{labels.map((x) => <Th key={x} right>{x}</Th>)}<Th right>{gen.st === "pnl" ? "Total" : "Closing"}</Th></> :
            <><Th right>Scenario</Th><Th right>Comparison</Th><Th right>Δ</Th><Th right>Δ %</Th></>}</tr></thead>
        <tbody>{lines.map((l) => {
          const other = cl(l.key); const va = variance(total(l), other ? total(other) : 0);
          return <tr key={l.key} className={cn(l.bold && "bg-surface font-semibold")}>
            <Td className="sticky left-0 bg-inherit">{l.label}</Td>
            {gen.view === "periods" ? <>{roll(l).map((x) => <Td key={x.label} right className={cn("num", x.value < 0 && "text-muted-foreground")}>{money(x.value)}</Td>)}<Td right className="num font-semibold">{money(total(l))}</Td></> :
              <><Td right className="num">{money(total(l))}</Td><Td right className="num">{money(other ? total(other) : 0)}</Td><Td right><Delta value={va.abs} suffix="" invert={total(l) < 0} /></Td><Td right><Delta value={va.pct} invert={total(l) < 0} /></Td></>}
          </tr>;
        })}</tbody>
      </GridTable>
      <p className="mt-3 text-xs text-muted-foreground">
        {gen.st === "pnl" ? "Revenues = projected quantity × projected selling price; Direct cost = quantity × BOM material cost for the period; operating expenses are % of each month's revenue."
          : <>Invested Capital = AR + Inventory + Pre-paid − AP − Other payables + PP&E + Other assets. Average {money(f.totals.avgIC, true)} · annualised operating return on IC <b className="text-foreground">{(f.totals.roic * 100).toFixed(1)}%</b>. PP&E = (starting PP&E ÷ starting-month revenue) × revenue.</>}
      </p>
    </div>
  );
}

function PriorFinancials() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const periods = useQuery(periodsQ);
  const prior = useQuery({ queryKey: ["prior_financials"], queryFn: async () => { const { data, error } = await supabase.from("prior_financials").select("*"); if (error) throw error; return data; } });
  const [open, setOpen] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const hist = (periods.data ?? []).filter((p) => p.kind === "historic");
  const key = (pid: string, line: string) => `${pid}|${line}`;
  const init = () => setVals(Object.fromEntries((prior.data ?? []).map((r) => [key(r.period_id, r.line), String(Math.round(Number(r.amount)))])));
  const bad = Object.values(vals).some((v) => v !== "" && !Number.isFinite(Number(v)));

  async function template() {
    const XLSX = await import("xlsx");
    const rows = [["line", ...hist.map((p) => p.start_date.slice(0, 7))], ...PRIOR_LINES.map(([k]) => [k, ...hist.map((p) => Number(vals[key(p.id, k)] ?? 0))])];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Prior year"); XLSX.writeFile(wb, "prior-year-financials.xlsx");
  }
  async function upload(fl: File) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await fl.arrayBuffer());
    const rows = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 });
    const head = (rows[0] ?? []).map(String);
    const next = { ...vals }; let n = 0;
    for (const r of rows.slice(1)) {
      const line = String(r[0] ?? "").trim(); if (!PRIOR_LINES.some(([k]) => k === line)) continue;
      head.forEach((h, i) => { const p = hist.find((x) => x.start_date.startsWith(h)); if (i > 0 && p && r[i] !== undefined && r[i] !== "") { next[key(p.id, line)] = String(r[i]); n++; } });
    }
    setVals(next); toast.info(`Loaded ${n} values — review and Save`);
  }
  async function save() {
    setBusy(true);
    const rows = Object.entries(vals).filter(([, v]) => v !== "").map(([k, v]) => { const [period_id, line] = k.split("|"); return { company_id: ws.company.id, period_id, line, amount: Number(v) }; });
    const { error } = await supabase.from("prior_financials").upsert(rows, { onConflict: "period_id,line" });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Last year's financials saved"); qc.invalidateQueries({ queryKey: ["prior_financials"] }); qc.invalidateQueries({ queryKey: ["finance"] }); setOpen(false);
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) init(); }}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Upload className="size-4" />Last year's financials</Button></DialogTrigger>
      <DialogContent className="max-w-[95vw] sm:max-w-5xl"><DialogHeader><DialogTitle>Last year's financials</DialogTitle>
        <DialogDescription>Enter monthly figures (preferred) or upload the Excel/CSV template. PP&E and other assets are closing balances; the last month sets the starting intensities.</DialogDescription></DialogHeader>
        <div className="flex gap-2"><Button size="sm" variant="outline" onClick={template}><Download className="size-4" />Template</Button>
          <input ref={file} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) upload(x); e.target.value = ""; }} />
          <Button size="sm" variant="outline" onClick={() => file.current?.click()}><Upload className="size-4" />Upload</Button></div>
        <div className="max-h-[55vh] overflow-auto"><table className="text-xs">
          <thead><tr><th className="sticky left-0 bg-card p-1 text-left">Line</th>{hist.map((p) => <th key={p.id} className="p-1 font-normal">{periodLabelOf(p)}</th>)}</tr></thead>
          <tbody>{PRIOR_LINES.map(([k, label]) => <tr key={k}><th className="sticky left-0 bg-card p-1 text-left font-medium">{label}</th>
            {hist.map((p) => <td key={p.id} className="p-0.5"><Input aria-label={`${label} ${p.start_date}`} className="h-7 w-24 text-right text-xs" value={vals[key(p.id, k)] ?? ""} onChange={(e) => setVals({ ...vals, [key(p.id, k)]: e.target.value })} /></td>)}</tr>)}</tbody>
        </table></div>
        {bad && <p className="text-xs text-destructive">All values must be numbers.</p>}
        <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={bad || busy} onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
