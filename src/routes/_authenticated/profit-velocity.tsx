import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { AlertTriangle, RotateCcw, Save } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { useModel, duplicateScenario, persistResults, loadModels } from "@/lib/data";
import { supabase } from "@/integrations/supabase/client";
import { computeScenario, optimalMix, type PreviewAdjust } from "@/lib/engine";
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

function LabeledSlider({ label, value, onChange, min = -30, max = 30, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <div>
      <div className="mb-2 flex justify-between text-xs"><span className="font-medium">{label}</span><span className="num font-semibold text-primary">{signedPct(value, 0)}</span></div>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} aria-label={label} />
    </div>
  );
}

function PV() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [adj, setAdj] = useState<Required<PreviewAdjust>>({ pricePct: 0, materialPct: 0, volumePct: 0, mixDelta: {} });
  const [selected, setSelected] = useState<string>("");
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const m = useModel(ws.scenarioId, adj);
  const sel = selected || m.result?.products.find((p) => p.rank === 1)?.id || "";

  const sensitivity = useMemo(() => {
    if (!m.input || !sel) return null;
    const steps = [-30, -20, -10, 0, 10, 20, 30];
    const pvOf = (a: PreviewAdjust) => computeScenario({ ...m.input!, adjust: a });
    const price = steps.map((s) => ({ x: s, pv: pvOf({ ...adj, pricePct: adj.pricePct + s }).products.find((p) => p.id === sel)!.pv }));
    const mat = steps.map((s) => ({ x: s, pv: pvOf({ ...adj, materialPct: adj.materialPct + s }).products.find((p) => p.id === sel)!.pv }));
    const mix = [-10, -5, 0, 5, 10, 15, 20].map((s) => {
      const r = pvOf({ ...adj, mixDelta: { ...adj.mixDelta, [sel]: (adj.mixDelta[sel] ?? 0) + s } });
      return { x: s, pv: r.totals.avgPV };
    });
    return { price, mat, mix };
  }, [m.input, sel, adj]);

  if (m.error) return <ErrorBanner error={m.error} />;
  if (m.isLoading || !m.result) return <LoadingBlock />;
  const r = m.result;
  const ranked = [...r.products].sort((a, b) => a.rank - b.rank);
  const opt = optimalMix(r, m.input!.constraintCapacityHours);
  const dirty = adj.pricePct || adj.materialPct || adj.volumePct || Object.values(adj.mixDelta).some(Boolean);
  const selP = r.products.find((p) => p.id === sel);
  const util = r.totals.utilization * 100;

  async function save() {
    if (!ws.scenario || saveName.trim().length < 2) return toast.error("Enter a name");
    setSaving(true);
    try {
      const s = await duplicateScenario(ws.scenario, saveName.trim(), ws.userId, "Simulation");
      const { data: drivers } = await supabase.from("drivers").select("*").eq("scenario_id", s.id);
      const mixNew = Object.fromEntries(r.products.map((p) => [p.id, Math.round(p.mixPct * 100) / 100]));
      for (const d of drivers ?? []) {
        let v = Number(d.value);
        if (d.category === "price" && adj.pricePct) v = ((1 + v / 100) * (1 + adj.pricePct / 100) - 1) * 100;
        else if (d.category === "material_cost" && adj.materialPct) v = ((1 + v / 100) * (1 + adj.materialPct / 100) - 1) * 100;
        else if (d.category === "volume" && adj.volumePct) v = Math.round(v * (1 + adj.volumePct / 100));
        else if (d.category === "mix" && d.entity_id && mixNew[d.entity_id] != null) v = mixNew[d.entity_id];
        else continue;
        await supabase.from("drivers").update({ value: Math.round(v * 100) / 100 }).eq("id", d.id);
      }
      const res = await loadModels([s.id]);
      await persistResults(s.id, ws.company.id, res[s.id]);
      await qc.invalidateQueries();
      ws.setScenarioId(s.id);
      toast.success("Saved as new simulation scenario");
      setSaveOpen(false);
      setAdj({ pricePct: 0, materialPct: 0, volumePct: 0, mixDelta: {} });
      navigate({ to: "/scenarios/$id", params: { id: s.id } });
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  }

  return (
    <div>
      <PageHeader title="Profit Velocity" description={`Products ranked by throughput per ${m.constraint?.name ?? "constraint"} hour. Move the sliders to preview; nothing is saved until you choose.`}
        actions={<>
          <Button size="sm" variant="outline" disabled={!dirty} onClick={() => setAdj({ pricePct: 0, materialPct: 0, volumePct: 0, mixDelta: {} })}><RotateCcw className="size-4" />Reset preview</Button>
          {ws.can("edit") && <Button size="sm" disabled={!dirty} onClick={() => { setSaveName(`${ws.scenario?.name} — simulation`); setSaveOpen(true); }}><Save className="size-4" />Save as scenario</Button>}
        </>} />

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi label="Operating profit" value={money(r.totals.profit, true)} hint={KPI_DEFS.PROFIT} />
            <Kpi label="Throughput" value={money(r.totals.throughput, true)} hint={KPI_DEFS.T} />
            <Kpi label="Avg PV / C-hr" value={money(r.totals.avgPV)} hint={KPI_DEFS.PV} />
            <Kpi label="Velocity score" value={num(r.totals.velocityScore)} hint={KPI_DEFS.SCORE} />
          </div>
          <GridTable>
            <thead><tr>
              <Th>#</Th><Th>Product</Th><Th right>Price</Th><Th right hint={KPI_DEFS.T}>Throughput</Th><Th right hint={KPI_DEFS.CM}>CM</Th>
              <Th right hint="Minutes per unit on the constraint resource">C-min</Th><Th right hint={KPI_DEFS.PV}>PV $/C-hr</Th><Th hint={KPI_DEFS.SCORE}>Score</Th><Th right>Mix %</Th><Th right>Mix ±pp</Th>
            </tr></thead>
            <tbody>{ranked.map((p) => (
              <tr key={p.id} onClick={() => setSelected(p.id)} className={cn("cursor-pointer hover:bg-surface", p.id === sel && "bg-accent")}>
                <Td className="font-mono text-xs text-muted-foreground">{p.rank}</Td>
                <Td><div className="font-medium">{p.name}</div><div className="font-mono text-xs text-muted-foreground">{p.sku}</div></Td>
                <Td right>{money2(p.price)}</Td><Td right>{money2(p.throughput)}</Td><Td right>{money2(p.cm)}</Td>
                <Td right>{num(p.constraintMinutes, 1)}</Td><Td right className="font-semibold">{money(p.pv)}</Td>
                <Td><div className="flex items-center gap-2"><div className="h-1.5 w-20 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${p.score}%` }} /></div><span className="num text-xs">{num(p.score)}</span></div></Td>
                <Td right>{num(p.mixPct, 1)}</Td>
                <Td right onClick={(e) => e.stopPropagation()}>
                  <Input type="number" aria-label={`Mix change for ${p.name}`} className="ml-auto h-7 w-16 text-right text-xs" value={adj.mixDelta[p.id] ?? 0}
                    onChange={(e) => setAdj({ ...adj, mixDelta: { ...adj.mixDelta, [p.id]: Number(e.target.value) || 0 } })} />
                </Td>
              </tr>))}</tbody>
          </GridTable>

          {sensitivity && selP && (
            <div className="grid gap-4 lg:grid-cols-3">
              {([["PV vs. price", sensitivity.price, "Selling price change"], ["PV vs. material cost", sensitivity.mat, "Material cost change"], ["Portfolio PV vs. mix", sensitivity.mix, `Mix change for ${selP.sku} (pp)`]] as const).map(([t, data, xl]) => (
                <Panel key={t} title={`${t} · ${selP.sku}`} hint={xl}>
                  <div className="h-44"><ResponsiveContainer><LineChart data={[...data]}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="x" tick={tick} tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}`} /><YAxis tick={tick} width={50} tickFormatter={(v) => money(v, true)} />
                    <Tooltip formatter={(v: number) => money(v)} labelFormatter={(l) => `${l > 0 ? "+" : ""}${l}`} /><ReferenceLine x={0} stroke="var(--color-muted-foreground)" />
                    <Line dataKey="pv" stroke="var(--color-chart-1)" strokeWidth={2} dot={{ r: 2 }} />
                  </LineChart></ResponsiveContainer></div>
                </Panel>))}
            </div>)}
        </div>

        <aside className="space-y-4">
          <Panel title="Drivers (preview)">
            <div className="space-y-6">
              <LabeledSlider label="Material cost" value={adj.materialPct} onChange={(v) => setAdj({ ...adj, materialPct: v })} />
              <LabeledSlider label="Selling price" value={adj.pricePct} onChange={(v) => setAdj({ ...adj, pricePct: v })} />
              <LabeledSlider label="Volume" value={adj.volumePct} onChange={(v) => setAdj({ ...adj, volumePct: v })} />
              {selP && <LabeledSlider label={`Mix · ${selP.sku} (pp)`} value={adj.mixDelta[sel] ?? 0} min={-20} max={20} onChange={(v) => setAdj({ ...adj, mixDelta: { ...adj.mixDelta, [sel]: v } })} />}
            </div>
          </Panel>
          <Panel title="Constraint capacity" hint={KPI_DEFS.CAP}>
            <div className="text-sm font-medium">{m.constraint?.name}</div>
            <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{num(r.totals.constraintHours)} of {num(r.totals.capacityHours)} hrs/yr</span><span className={cn("num font-semibold", util > 100 ? "text-negative" : util > 90 ? "text-warning" : "text-positive")}>{num(util, 1)}%</span></div>
            <Progress value={Math.min(100, util)} className="mt-2" aria-label="Constraint utilisation" />
            {r.overCapacity && <div className="mt-3 flex gap-2 rounded-md bg-negative-soft p-2 text-xs text-negative"><AlertTriangle className="size-4 shrink-0" />Plan exceeds capacity in at least one month.</div>}
          </Panel>
          <Panel title="Optimal mix (TOC)" hint="Fills monthly constraint capacity by PV rank, capped at each product's planned demand.">
            <div className="space-y-1.5 text-xs">
              {opt.plan.map((p) => (
                <div key={p.id} className="flex items-center justify-between"><span className="font-mono">{p.sku}</span>
                  <span className="num text-muted-foreground">{num(p.units)} / {num(p.demand)} u</span><span className="num w-12 text-right font-medium">{num(p.mixPct, 1)}%</span></div>))}
            </div>
            <div className="mt-3 border-t pt-2 text-xs">Monthly throughput: <b className="num">{money(opt.monthlyThroughput)}</b> · spare {num(opt.unusedHours)} C-hrs</div>
          </Panel>
        </aside>
      </div>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Save as scenario</DialogTitle></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="svn">Scenario name</Label><Input id="svn" value={saveName} onChange={(e) => setSaveName(e.target.value)} /></div>
          <p className="text-xs text-muted-foreground">Creates a new Simulation scenario based on "{ws.scenario?.name}" with these adjustments applied to its drivers.</p>
          <DialogFooter><Button variant="outline" onClick={() => setSaveOpen(false)}>Cancel</Button><Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
