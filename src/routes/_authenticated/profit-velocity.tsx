import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { AlertTriangle, RotateCcw, Save } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { duplicateScenario } from "@/lib/data";
import { supabase } from "@/integrations/supabase/client";
import { buildFinance, loadFinanceRaw, type FinanceAdjust } from "@/lib/finance-data";
import { machinesQ, routingsQ } from "@/lib/project";
import { productVelocity, optimalMix } from "@/lib/velocity";
import { PageHeader, Panel, GridTable, Th, Td, LoadingBlock, ErrorBanner, KPI_DEFS, Kpi } from "@/components/kit";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { money, money2, num, signedPct } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/profit-velocity")({
  head: () => ({ meta: [{ title: "Profit Velocity — AndaFlow" }, { name: "description", content: "Rank products by throughput per constraint-hour and simulate drivers live." }, { property: "og:title", content: "Profit Velocity — AndaFlow" }, { property: "og:description", content: "Rank products by throughput per constraint-hour and simulate drivers live." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: PV,
});

const tick = { fontSize: 11, fill: "var(--color-muted-foreground)" };
type Adj = { pricePct: number; materialPct: number; volumePct: number; volumeBy: Record<string, number> };
const ZERO: Adj = { pricePct: 0, materialPct: 0, volumePct: 0, volumeBy: {} };

function LabeledSlider({ label, value, onChange, min = -30, max = 30 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <div>
      <div className="mb-2 flex justify-between text-xs"><span className="font-medium">{label}</span><span className="num font-semibold text-primary">{signedPct(value, 0)}</span></div>
      <Slider value={[value]} min={min} max={max} step={1} onValueChange={([v]) => onChange(v)} aria-label={label} />
    </div>
  );
}

function PV() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [adj, setAdj] = useState<Adj>(ZERO);
  const [selected, setSelected] = useState("");
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const raw = useQuery({ queryKey: ["finance", ws.scenarioId], enabled: !!ws.scenarioId, queryFn: () => loadFinanceRaw(ws.scenarioId) });
  const routings = useQuery(routingsQ), machines = useQuery(machinesQ);

  const model = useMemo(() => {
    if (!raw.data || !routings.data || !machines.data) return null;
    const rts = routings.data.map((r) => ({ productId: r.product_id, machineId: r.machine_id, sequence: r.sequence, setupMin: Number(r.setup_min), cycleMin: Number(r.cycle_min) }));
    const ms = machines.data.map((m) => ({ id: m.id, name: m.name, availableHours: Number(m.available_hours) }));
    const capOverride = Number(raw.data.drivers.find((d) => d.category === "scenario_adj" && d.key === "constraint_capacity_hours")?.value ?? 0);
    const run = (a: FinanceAdjust) => { const f = buildFinance(raw.data!, a); return { f, v: productVelocity(f.products, rts, ms, capOverride) }; };
    return { run, ...run(adj) };
  }, [raw.data, routings.data, machines.data, adj]);

  const v = model?.v;
  const sel = selected || [...(v?.rows ?? [])].sort((a, b) => a.rank - b.rank)[0]?.id || "";
  const sensitivity = useMemo(() => {
    if (!model || !sel) return null;
    const steps = [-30, -20, -10, 0, 10, 20, 30];
    const pvOf = (a: Adj) => model.run(a).v.rows.find((p) => p.id === sel)?.pv ?? 0;
    return {
      price: steps.map((s) => ({ x: s, pv: pvOf({ ...adj, pricePct: adj.pricePct + s }) })),
      mat: steps.map((s) => ({ x: s, pv: pvOf({ ...adj, materialPct: adj.materialPct + s }) })),
      mix: steps.map((s) => ({ x: s, pv: model.run({ ...adj, volumeBy: { ...adj.volumeBy, [sel]: (adj.volumeBy[sel] ?? 0) + s } }).v.avgPV })),
    };
  }, [model, sel, adj]);

  const err = raw.error ?? routings.error ?? machines.error;
  if (err) return <ErrorBanner error={err} />;
  if (!model || !v) return <LoadingBlock />;
  const f = model.f, H = f.forecast.length;
  const ranked = [...v.rows].sort((a, b) => a.rank - b.rank);
  const opt = optimalMix(v, Object.fromEntries(f.products.map((p) => [p.id, p.maxPotential])), H);
  const dirty = adj.pricePct || adj.materialPct || adj.volumePct || Object.values(adj.volumeBy).some(Boolean);
  const selP = v.rows.find((p) => p.id === sel);
  const util = v.utilization * 100;

  async function save() {
    if (!ws.scenario || saveName.trim().length < 2) return toast.error("Enter a name");
    setSaving(true);
    try {
      const s = await duplicateScenario(ws.scenario, saveName.trim(), ws.userId, "Simulation");
      const { data: drv } = await supabase.from("drivers").select("*").eq("scenario_id", s.id);
      const cur = (k: string) => Number(drv?.find((d) => d.category === "scenario_adj" && d.key === k)?.value ?? 0);
      const comb = (a: number, b: number) => Math.round(((1 + a / 100) * (1 + b / 100) - 1) * 10000) / 100;
      // Price/material % compound with any existing scenario adjustment; volumes are frozen as absolute forecast units (method 3).
      await supabase.from("drivers").delete().eq("scenario_id", s.id).in("category", ["scenario_adj", "vol_method", "vol_abs"]).neq("key", "constraint_capacity_hours");
      const rows: { company_id: string; scenario_id: string; category: string; key: string; value: number; unit: string; entity_id?: string; period?: number }[] = [
        { company_id: ws.company.id, scenario_id: s.id, category: "scenario_adj", key: "price_pct", value: comb(cur("price_pct"), adj.pricePct), unit: "%" },
        { company_id: ws.company.id, scenario_id: s.id, category: "scenario_adj", key: "material_pct", value: comb(cur("material_pct"), adj.materialPct), unit: "%" },
      ];
      for (const p of f.products) {
        rows.push({ company_id: ws.company.id, scenario_id: s.id, category: "vol_method", key: "method", entity_id: p.id, value: 3, unit: "method" });
        p.volume.forEach((q, t) => rows.push({ company_id: ws.company.id, scenario_id: s.id, category: "vol_abs", key: "units", entity_id: p.id, period: t + 1, value: Math.round(q * 100) / 100, unit: "units" }));
      }
      const { error } = await supabase.from("drivers").insert(rows);
      if (error) throw error;
      await qc.invalidateQueries();
      ws.setScenarioId(s.id);
      toast.success("Saved as new simulation scenario");
      setSaveOpen(false); setAdj(ZERO);
      navigate({ to: "/scenarios/$id", params: { id: s.id } });
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  }

  return (
    <div>
      <PageHeader title="Profit Velocity" description={`Forecast products ranked by throughput per ${v.plant?.name ?? "constraint"} hour. Move the sliders to preview; nothing is saved until you choose.`}
        actions={<>
          <Button size="sm" variant="outline" disabled={!dirty} onClick={() => setAdj(ZERO)}><RotateCcw className="size-4" />Reset preview</Button>
          {ws.can("edit") && <Button size="sm" disabled={!dirty} onClick={() => { setSaveName(`${ws.scenario?.name} — simulation`); setSaveOpen(true); }}><Save className="size-4" />Save as scenario</Button>}
        </>} />

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi label="Operating profit" value={money(f.totals.operatingProfit, true)} hint="Same as the P&L operating profit for the forecast horizon." />
            <Kpi label="Throughput" value={money(f.totals.throughput, true)} hint={KPI_DEFS.T} />
            <Kpi label="Avg PV / C-hr" value={money(v.avgPV)} hint={KPI_DEFS.PV} />
            <Kpi label="ROIC" value={`${(f.totals.roic * 100).toFixed(1)}%`} hint="Annualised operating profit ÷ average invested capital." />
          </div>
          <GridTable>
            <thead><tr>
              <Th>#</Th><Th>Product</Th><Th right>Avg price</Th><Th right hint="Price − material cost, volume-weighted">T / unit</Th><Th right>Units</Th>
              <Th right hint="Hours per unit on the product's bottleneck machine">CT hrs/unit</Th><Th right hint={KPI_DEFS.PV}>PV $/C-hr</Th><Th hint={KPI_DEFS.SCORE}>Score</Th><Th right>Mix %</Th><Th right>Volume ±%</Th>
            </tr></thead>
            <tbody>{ranked.map((p) => (
              <tr key={p.id} onClick={() => setSelected(p.id)} className={cn("cursor-pointer hover:bg-surface", p.id === sel && "bg-accent")}>
                <Td className="font-mono text-xs text-muted-foreground">{p.rank}</Td>
                <Td><div className="font-medium">{p.name}</div><div className="font-mono text-xs text-muted-foreground">{p.sku}{p.constraintMachine ? ` · ${p.constraintMachine}` : ""}</div></Td>
                <Td right>{money2(p.price)}</Td><Td right>{money2(p.tpu)}</Td><Td right>{num(p.units)}</Td>
                <Td right>{num(p.ctHrs, 3)}</Td><Td right className="font-semibold">{p.pv == null ? "—" : money(p.pv)}</Td>
                <Td><div className="flex items-center gap-2"><div className="h-1.5 w-20 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${p.score}%` }} /></div><span className="num text-xs">{num(p.score)}</span></div></Td>
                <Td right>{num(p.mixPct, 1)}</Td>
                <Td right onClick={(e) => e.stopPropagation()}>
                  <Input type="number" aria-label={`Volume change for ${p.name}`} className="ml-auto h-7 w-16 text-right text-xs" value={adj.volumeBy[p.id] ?? 0}
                    onChange={(e) => setAdj({ ...adj, volumeBy: { ...adj.volumeBy, [p.id]: Number(e.target.value) || 0 } })} />
                </Td>
              </tr>))}</tbody>
          </GridTable>

          {sensitivity && selP && (
            <div className="grid gap-4 lg:grid-cols-3">
              {([["PV vs. price", sensitivity.price, "Selling price change %"], ["PV vs. material cost", sensitivity.mat, "Material cost change %"], ["Portfolio PV vs. volume", sensitivity.mix, `Volume change for ${selP.sku} %`]] as const).map(([t, data, xl]) => (
                <Panel key={t} title={`${t} · ${selP.sku}`} hint={xl}>
                  <div className="h-44"><ResponsiveContainer><LineChart data={[...data]}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="x" tick={tick} tickFormatter={(x) => `${x > 0 ? "+" : ""}${x}`} /><YAxis tick={tick} width={50} tickFormatter={(x) => money(x, true)} />
                    <Tooltip formatter={(x: number) => money(x)} labelFormatter={(l) => `${l > 0 ? "+" : ""}${l}%`} /><ReferenceLine x={0} stroke="var(--color-muted-foreground)" />
                    <Line dataKey="pv" stroke="var(--color-chart-1)" strokeWidth={2} dot={{ r: 2 }} />
                  </LineChart></ResponsiveContainer></div>
                </Panel>))}
            </div>)}
        </div>

        <aside className="space-y-4">
          <Panel title="Drivers (preview)">
            <div className="space-y-6">
              <LabeledSlider label="Material cost" value={adj.materialPct} onChange={(x) => setAdj({ ...adj, materialPct: x })} />
              <LabeledSlider label="Selling price" value={adj.pricePct} onChange={(x) => setAdj({ ...adj, pricePct: x })} />
              <LabeledSlider label="Volume (all products)" value={adj.volumePct} onChange={(x) => setAdj({ ...adj, volumePct: x })} />
              {selP && <LabeledSlider label={`Volume · ${selP.sku}`} value={adj.volumeBy[sel] ?? 0} min={-50} max={50} onChange={(x) => setAdj({ ...adj, volumeBy: { ...adj.volumeBy, [sel]: x } })} />}
            </div>
          </Panel>
          <Panel title="Constraint capacity" hint={KPI_DEFS.CAP}>
            <div className="text-sm font-medium">{v.plant?.name ?? "No routed machines"}</div>
            <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{num(v.usedHours)} of {num(v.capacityHours)} hrs over {H} months</span><span className={cn("num font-semibold", util > 100 ? "text-negative" : util > 90 ? "text-warning" : "text-positive")}>{num(util, 1)}%</span></div>
            <Progress value={Math.min(100, util)} className="mt-2" aria-label="Constraint utilisation" />
            {util > 100 && <div className="mt-3 flex gap-2 rounded-md bg-negative-soft p-2 text-xs text-negative"><AlertTriangle className="size-4 shrink-0" />Forecast exceeds constraint capacity.</div>}
          </Panel>
          <Panel title="Optimal mix (TOC)" hint="Fills constraint hours by PV rank, capped at each product's max potential sales (or its forecast units).">
            <div className="space-y-1.5 text-xs">
              {opt.plan.map((p) => (
                <div key={p.id} className="flex items-center justify-between"><span className="font-mono">{p.sku}</span>
                  <span className="num text-muted-foreground">{num(p.units)} / {num(p.demand)} u</span><span className="num w-12 text-right font-medium">{num(p.mixPct, 1)}%</span></div>))}
            </div>
            <div className="mt-3 border-t pt-2 text-xs">Horizon throughput: <b className="num">{money(opt.throughput)}</b> · spare {num(opt.unusedHours)} C-hrs</div>
          </Panel>
        </aside>
      </div>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Save as scenario</DialogTitle></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="svn">Scenario name</Label><Input id="svn" value={saveName} onChange={(e) => setSaveName(e.target.value)} /></div>
          <p className="text-xs text-muted-foreground">Creates a new Simulation scenario based on "{ws.scenario?.name}" with these price, cost and volume changes applied to its forecast.</p>
          <DialogFooter><Button variant="outline" onClick={() => setSaveOpen(false)}>Cancel</Button><Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
