import { createFileRoute } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TrendingUp, PieChart, Percent, Wallet, Building2 } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { driversQ, productsQ, qk, type Driver } from "@/lib/data";
import { periodsQ, periodLabelOf } from "@/lib/project";
import { METHOD_LABEL, validatePct100, type VolumeMethod } from "@/lib/finance";
import { PageHeader, LoadingBlock, ErrorBanner } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/finance-drivers")({
  head: () => ({ meta: [{ title: "Finance Drivers — AndaFlow" }, { name: "description", content: "Volume projection methods, distribution, % of revenue and invested capital drivers per scenario." }, { property: "og:title", content: "Finance Drivers — AndaFlow" }, { property: "og:description", content: "Volume projection methods, distribution, % of revenue and invested capital drivers per scenario." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: FinanceDrivers,
});

type Val = { period: number | null; value: number };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Replaces all driver rows for (category, key, entity) in a scenario. */
async function saveDrivers(companyId: string, scenarioId: string, category: string, key: string, entityId: string | null, unit: string, vals: Val[]) {
  let del = supabase.from("drivers").delete().eq("scenario_id", scenarioId).eq("category", category).eq("key", key);
  del = entityId ? del.eq("entity_id", entityId) : del.is("entity_id", null);
  const { error } = await del; if (error) throw new Error(error.message);
  if (!vals.length) return;
  const { error: e2 } = await supabase.from("drivers").insert(vals.map((v) => ({ company_id: companyId, scenario_id: scenarioId, category, key, entity_id: entityId, unit, period: v.period, value: v.value })));
  if (e2) throw new Error(e2.message);
}
const get = (d: Driver[], cat: string, key: string | null, entity: string | null, period: number | null) =>
  d.find((x) => x.category === cat && (key == null || x.key === key) && (entity == null || x.entity_id === entity) && x.period === period);

function Shell({ title, icon, text, disabled, onOpen, onSave, invalid, children }: { title: string; icon: ReactNode; text: string; disabled: boolean; onOpen: () => void; onSave: () => Promise<void>; invalid: string | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">{icon}{title}</div>
      <p className="flex-1 text-xs text-muted-foreground">{text}</p>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) onOpen(); }}>
        <DialogTrigger asChild><Button size="sm" className="self-start" disabled={disabled}>Edit</Button></DialogTrigger>
        <DialogContent className="max-w-[95vw] sm:max-w-3xl"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{text}</DialogDescription></DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-auto">{children}</div>
          {invalid && <p className="text-xs text-destructive">{invalid}</p>}
          <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!!invalid || busy} onClick={async () => { setBusy(true); try { await onSave(); toast.success(`${title} saved`); setOpen(false); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const numIn = (v: string, set: (s: string) => void, label: string, w = "w-20") => <Input aria-label={label} type="number" className={`h-8 ${w} text-right`} value={v} onChange={(e) => set(e.target.value)} />;
const isNum = (s: string) => s !== "" && Number.isFinite(Number(s));

function FinanceDrivers() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const drivers = useQuery(driversQ(ws.scenarioId)), products = useQuery(productsQ), periods = useQuery(periodsQ);
  // volume
  const [pid, setPid] = useState(""); const [year, setYear] = useState(1); const [method, setMethod] = useState<VolumeMethod>(4);
  const [vMonth, setVMonth] = useState<string[]>([]); const [vAnnual, setVAnnual] = useState("0");
  // distribution
  const [dist, setDist] = useState<string[]>(Array(12).fill(""));
  // opex / ic
  const [fixed, setFixed] = useState<Record<string, boolean>>({});
  const [vals, setVals] = useState<Record<string, string[]>>({});
  const err = [drivers, products, periods].find((x) => x.error)?.error;
  if (err) return <ErrorBanner error={err} />;
  if (!drivers.data || !products.data || !periods.data) return <LoadingBlock />;
  const d = drivers.data, fc = periods.data.filter((p) => p.kind === "forecast"), H = fc.length, years = Math.max(1, Math.ceil(H / 12));
  const locked = !!ws.scenario?.is_locked || !ws.can("edit");
  const done = () => { qc.invalidateQueries({ queryKey: qk.drivers(ws.scenarioId) }); qc.invalidateQueries({ queryKey: ["finance"] }); };
  const cid = ws.company.id, sid = ws.scenarioId;
  const yearMonths = (y: number) => fc.slice((y - 1) * 12, y * 12).map((p, i) => ({ p, t: (y - 1) * 12 + i + 1 }));
  const monthCat = (m: VolumeMethod) => (m === 1 ? "vol_yoy" : m === 2 ? "vol_prev" : "vol_abs");

  const loadVolume = (p: string, y: number, m?: VolumeMethod) => {
    const meth = m ?? ((Number(get(d, "vol_method", null, p, y)?.value ?? 4)) as VolumeMethod);
    setPid(p); setYear(y); setMethod(meth);
    setVAnnual(String(get(d, "vol_annual", null, p, y)?.value ?? 0));
    if (meth !== 4) setVMonth(yearMonths(y).map(({ t }) => String(get(d, monthCat(meth), null, p, t)?.value ?? "")));
  };
  const sku = products.data.find((x) => x.id === pid)?.sku ?? "";
  const volInvalid = !pid ? "Choose a product" : method === 4 ? (isNum(vAnnual) ? null : "Enter an annual growth rate") : vMonth.some((x) => !isNum(x)) ? "Fill every month" : method === 3 && vMonth.some((x) => Number(x) < 0) ? "Quantities can't be negative" : null;
  async function saveVolume() {
    const p = products.data!.find((x) => x.id === pid)!;
    const others = d.filter((x) => x.category === "vol_method" && x.entity_id === pid && x.period !== year).map((x) => ({ period: x.period, value: Number(x.value) }));
    await saveDrivers(cid, sid, "vol_method", p.sku, pid, "method", [...others, { period: year, value: method }]);
    if (method === 4) {
      const o = d.filter((x) => x.category === "vol_annual" && x.entity_id === pid && x.period !== year).map((x) => ({ period: x.period, value: Number(x.value) }));
      await saveDrivers(cid, sid, "vol_annual", p.sku, pid, "%", [...o, { period: year, value: Number(vAnnual) }]);
    } else {
      const cat = monthCat(method); const ts = yearMonths(year).map((x) => x.t);
      const o = d.filter((x) => x.category === cat && x.entity_id === pid && !ts.includes(x.period ?? -1)).map((x) => ({ period: x.period, value: Number(x.value) }));
      await saveDrivers(cid, sid, cat, p.sku, pid, method === 3 ? "units" : "%", [...o, ...ts.map((t, i) => ({ period: t, value: Number(vMonth[i]) }))]);
    }
    done();
  }

  const distInvalid = dist.some((x) => !isNum(x)) ? "Fill every month" : validatePct100(dist.map(Number), "Distribution %");

  const SERIES: Record<string, { cat: string; label: string; unit: string }> = {
    conversion_cost: { cat: "opex_pct", label: "Conversion cost %", unit: "%" }, sales_marketing: { cat: "opex_pct", label: "Sales & marketing %", unit: "%" }, general_admin: { cat: "opex_pct", label: "General & admin %", unit: "%" },
    ar_m0: { cat: "ic", label: "AR collected in month %", unit: "%" }, ar_m1: { cat: "ic", label: "AR collected month +1 %", unit: "%" }, ar_m2: { cat: "ic", label: "AR collected month +2 %", unit: "%" },
    inventory: { cat: "ic", label: "Inventory × direct cost", unit: "x" }, prepaid: { cat: "ic", label: "Pre-paid × (conversion + G&A)", unit: "x" }, ap: { cat: "ic", label: "Accounts payable × direct cost", unit: "x" },
    other_payables: { cat: "ic", label: "Other payables × (conversion + G&A)", unit: "x" }, depreciation_pct: { cat: "ic", label: "Depreciation % of previous PP&E (monthly)", unit: "%" },
  };
  const loadSeries = (keys: string[]) => {
    const fx: Record<string, boolean> = {}, vs: Record<string, string[]> = {};
    for (const k of keys) {
      const rows = d.filter((x) => x.category === SERIES[k].cat && x.key === k);
      const f = rows.find((r) => r.period == null);
      fx[k] = !rows.some((r) => r.period != null);
      vs[k] = fx[k] ? [String(f?.value ?? 0)] : Array.from({ length: H }, (_, t) => String(rows.find((r) => r.period === t + 1)?.value ?? f?.value ?? 0));
    }
    setFixed(fx); setVals(vs);
  };
  const seriesEditor = (keys: string[]) => keys.map((k) => (
    <div key={k} className="space-y-1 rounded-md border p-2">
      <div className="flex items-center justify-between gap-2"><Label className="text-sm">{SERIES[k].label}</Label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Fixed for all periods<Switch checked={!!fixed[k]} onCheckedChange={(v) => { setFixed({ ...fixed, [k]: v }); setVals({ ...vals, [k]: v ? [vals[k]?.[0] ?? "0"] : Array(H).fill(vals[k]?.[0] ?? "0") }); }} /></label></div>
      {fixed[k] ? numIn(vals[k]?.[0] ?? "", (s) => setVals({ ...vals, [k]: [s] }), SERIES[k].label, "w-28")
        : <div className="flex flex-wrap gap-1">{fc.map((p, t) => <div key={p.id} className="text-center text-[10px] text-muted-foreground">{periodLabelOf(p)}{numIn(vals[k]?.[t] ?? "", (s) => { const a = [...(vals[k] ?? [])]; a[t] = s; setVals({ ...vals, [k]: a }); }, `${SERIES[k].label} ${p.start_date}`)}</div>)}</div>}
    </div>));
  const seriesInvalid = (keys: string[], arCheck = false) => {
    if (keys.some((k) => (vals[k] ?? []).some((x) => !isNum(x) || Number(x) < 0))) return "All values must be numbers of 0 or more";
    if (arCheck) {
      for (let t = 0; t < H; t++) {
        const at = (k: string) => Number(fixed[k] ? vals[k]?.[0] : vals[k]?.[t]);
        const e = validatePct100([at("ar_m0"), at("ar_m1"), at("ar_m2")], `AR collection lag${fixed.ar_m0 && fixed.ar_m1 && fixed.ar_m2 ? "" : ` (${periodLabelOf(fc[t])})`}`);
        if (e) return e;
      }
    }
    return null;
  };
  const saveSeries = async (keys: string[]) => {
    for (const k of keys) await saveDrivers(cid, sid, SERIES[k].cat, k, null, SERIES[k].unit, fixed[k] ? [{ period: null, value: Number(vals[k][0]) }] : vals[k].map((v, t) => ({ period: t + 1, value: Number(v) })));
    done();
  };
  const OPEX = ["conversion_cost", "sales_marketing", "general_admin"], WC = ["ar_m0", "ar_m1", "ar_m2", "inventory", "prepaid", "ap", "other_payables"], PPE = ["depreciation_pct"];

  return (
    <div>
      <PageHeader title="Finance Drivers" description={`Inputs for "${ws.scenario?.name}". ${locked ? "This scenario is locked or you have view-only access." : "Changes apply to this scenario only; actuals are never touched."}`} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Shell title="Sales volume projection" icon={<TrendingUp className="size-4 text-primary" />} disabled={locked} invalid={volInvalid}
          text="Choose the projection method per product and forecast year, then enter its growth table, quantities or annual growth rate."
          onOpen={() => { setPid(""); setVMonth([]); }} onSave={saveVolume}>
          <div className="flex flex-wrap gap-2">
            <Select value={pid} onValueChange={(v) => loadVolume(v, year)}><SelectTrigger className="w-60" aria-label="Product"><SelectValue placeholder="Choose product…" /></SelectTrigger>
              <SelectContent>{products.data.map((p) => <SelectItem key={p.id} value={p.id}>{p.sku} · {p.name}</SelectItem>)}</SelectContent></Select>
            <Select value={String(year)} onValueChange={(v) => pid && loadVolume(pid, Number(v))}><SelectTrigger className="w-36" aria-label="Forecast year"><SelectValue /></SelectTrigger>
              <SelectContent>{Array.from({ length: years }, (_, i) => <SelectItem key={i} value={String(i + 1)}>Forecast year {i + 1}</SelectItem>)}</SelectContent></Select>
            {pid && <Select value={String(method)} onValueChange={(v) => loadVolume(pid, year, Number(v) as VolumeMethod)}><SelectTrigger className="w-72" aria-label="Method"><SelectValue /></SelectTrigger>
              <SelectContent>{([1, 2, 3, 4] as VolumeMethod[]).map((m) => <SelectItem key={m} value={String(m)}>{METHOD_LABEL[m]}</SelectItem>)}</SelectContent></Select>}
          </div>
          {pid && (method === 4 ? <div className="space-y-1"><Label>Annual growth rate for {sku}, year {year} (%)</Label>{numIn(vAnnual, setVAnnual, "Annual growth", "w-28")}
            <p className="text-xs text-muted-foreground">Annual qty = prior 12 months × (1 + g); monthly qty = annual × distribution %.</p></div>
            : <div className="flex flex-wrap gap-1">{yearMonths(year).map(({ p }, i) => <div key={p.id} className="text-center text-[10px] text-muted-foreground">{periodLabelOf(p)}{numIn(vMonth[i] ?? "", (s) => { const a = [...vMonth]; a[i] = s; setVMonth(a); }, `${p.start_date}`)}</div>)}
              <p className="w-full text-xs text-muted-foreground">{method === 1 ? "Growth % vs the same month last year." : method === 2 ? "Growth % vs the previous month." : "Projected units per month."}</p></div>)}
        </Shell>
        <Shell title="Monthly distribution %" icon={<PieChart className="size-4 text-primary" />} disabled={locked} invalid={distInvalid}
          text="Spreads annual quantities across Jan–Dec for the annual growth method. The 12 values must total 100%."
          onOpen={() => setDist(Array.from({ length: 12 }, (_, m) => String(get(d, "distribution", null, null, m + 1)?.value ?? "")))}
          onSave={async () => { await saveDrivers(cid, sid, "distribution", "month", null, "%", dist.map((v, m) => ({ period: m + 1, value: Number(v) }))); done(); }}>
          <div className="flex flex-wrap gap-1">{MONTHS.map((m, i) => <div key={m} className="text-center text-[10px] text-muted-foreground">{m}{numIn(dist[i], (s) => { const a = [...dist]; a[i] = s; setDist(a); }, m)}</div>)}</div>
          <p className="text-xs">Total: <b>{dist.reduce((a, b) => a + (Number(b) || 0), 0).toFixed(2)}%</b></p>
        </Shell>
        <Shell title="% of revenue" icon={<Percent className="size-4 text-primary" />} disabled={locked} invalid={seriesInvalid(OPEX)}
          text="Conversion cost, Sales & Marketing and G&A as a % of each month's revenue." onOpen={() => loadSeries(OPEX)} onSave={() => saveSeries(OPEX)}>
          {seriesEditor(OPEX)}
        </Shell>
        <Shell title="Working capital" icon={<Wallet className="size-4 text-primary" />} disabled={locked} invalid={seriesInvalid(WC, true)}
          text="AR collection lag (must total 100%) and multiples for inventory, pre-paid, payables and other payables. Tip: use fixed values at setup for speed."
          onOpen={() => loadSeries(WC)} onSave={() => saveSeries(WC)}>
          {seriesEditor(WC)}
        </Shell>
        <Shell title="PP&E" icon={<Building2 className="size-4 text-primary" />} disabled={locked} invalid={seriesInvalid(PPE)}
          text="Depreciation (= maintenance capex) as % of previous PP&E. Required PP&E = starting asset intensity × revenue; other assets follow the same intensity logic."
          onOpen={() => loadSeries(PPE)} onSave={() => saveSeries(PPE)}>
          {seriesEditor(PPE)}
        </Shell>
      </div>
    </div>
  );
}
