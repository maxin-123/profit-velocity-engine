import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, History, Save } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { driversQ, type Driver } from "@/lib/data";
import { useFinance } from "@/lib/finance-data";
import { PageHeader, Panel, LoadingBlock, ErrorBanner, LockedBanner, Kpi } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { money } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/drivers")({
  head: () => ({ meta: [{ title: "Drivers & Assumptions — AndaFlow" }, { name: "description", content: "Scenario-level price and cost adjustments, constraint capacity and links to finance drivers." }, { property: "og:title", content: "Drivers & Assumptions — AndaFlow" }, { property: "og:description", content: "Scenario-level price and cost adjustments, constraint capacity and links to finance drivers." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Drivers,
});

const FIELDS = [
  { key: "price_pct", label: "Selling price adjustment (%)", unit: "%", help: "Applied on top of every forecast selling price in this scenario.", min: -90, max: 500 },
  { key: "material_pct", label: "Material cost adjustment (%)", unit: "%", help: "Applied on top of every forecast material cost in this scenario.", min: -90, max: 500 },
  { key: "constraint_capacity_hours", label: "Constraint capacity override (hours, whole forecast)", unit: "hours", help: "Leave 0 to use the bottleneck machine's available hours × forecast months.", min: 0, max: 1e7 },
] as const;

function Drivers() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const drivers = useQuery(driversQ(ws.scenarioId));
  const fin = useFinance(ws.scenarioId);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [histFor, setHistFor] = useState<Driver | null>(null);
  const [saving, setSaving] = useState(false);
  const history = useQuery({
    queryKey: ["driver_versions", histFor?.id], enabled: !!histFor,
    queryFn: async () => { const { data, error } = await supabase.from("driver_versions").select("*").eq("driver_id", histFor!.id).order("changed_at", { ascending: false }); if (error) throw error; return data; },
  });
  const locked = !!ws.scenario?.is_locked;
  const editable = ws.can("edit") && !locked;
  if (drivers.error) return <ErrorBanner error={drivers.error} />;
  if (!drivers.data) return <LoadingBlock />;
  const row = (k: string) => drivers.data.find((d) => d.category === "scenario_adj" && d.key === k);
  const val = (k: string) => edits[k] ?? String(row(k)?.value ?? 0);
  const errs = Object.fromEntries(FIELDS.map((f) => { const n = Number(val(f.key)); return [f.key, !Number.isFinite(n) || n < f.min || n > f.max ? `Between ${f.min} and ${f.max}` : null]; }));

  async function save() {
    if (Object.values(errs).some(Boolean)) return toast.error("Fix the highlighted values first");
    setSaving(true);
    try {
      for (const f of FIELDS) {
        if (edits[f.key] == null) continue;
        const r = row(f.key), value = Number(edits[f.key]);
        const { error } = r ? await supabase.from("drivers").update({ value }).eq("id", r.id)
          : await supabase.from("drivers").insert({ company_id: ws.company.id, scenario_id: ws.scenarioId, category: "scenario_adj", key: f.key, value, unit: f.unit });
        if (error) throw error;
      }
      setEdits({}); await qc.invalidateQueries();
      toast.success("Saved — statements, profit velocity and reports updated");
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  }
  async function restore(value: number) {
    if (!histFor) return;
    const { error } = await supabase.from("drivers").update({ value }).eq("id", histFor.id);
    if (error) return toast.error(error.message);
    toast.success("Value restored"); setHistFor(null); qc.invalidateQueries();
  }

  return (
    <div>
      <PageHeader title="Drivers & Assumptions" description="Scenario-level adjustments on top of dated prices and costs. Volume, opex and invested-capital drivers live in Finance Drivers."
        actions={editable && <>
          <Button size="sm" variant="outline" disabled={!Object.keys(edits).length} onClick={() => setEdits({})}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={!Object.keys(edits).length || saving}><Save className="size-4" />{saving ? "Saving…" : "Save"}</Button>
        </>} />
      {locked && <LockedBanner />}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Panel title={`Scenario adjustments · ${ws.scenario?.name ?? ""}`}>
          <div className="space-y-5">
            {FIELDS.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <div className="flex items-center justify-between"><Label htmlFor={f.key}>{f.label}</Label>
                  {row(f.key) && <Button size="sm" variant="ghost" onClick={() => setHistFor(row(f.key)!)}><History className="size-4" />History</Button>}</div>
                <Input id={f.key} type="number" disabled={!editable} value={val(f.key)} onChange={(e) => setEdits({ ...edits, [f.key]: e.target.value })} className="max-w-xs" />
                <p className={errs[f.key] ? "text-xs text-negative" : "text-xs text-muted-foreground"}>{errs[f.key] ?? f.help}</p>
              </div>))}
          </div>
        </Panel>
        <aside className="space-y-4">
          {fin.finance && <><Kpi label="Forecast operating profit" value={money(fin.finance.totals.operatingProfit, true)} /><Kpi label="ROIC" value={`${(fin.finance.totals.roic * 100).toFixed(1)}%`} /></>}
          <Panel title="More drivers">
            <div className="space-y-2 text-sm">
              <Button asChild variant="outline" className="w-full justify-between"><Link to="/finance-drivers">Volume, opex & invested capital <ArrowRight className="size-4" /></Link></Button>
              <Button asChild variant="outline" className="w-full justify-between"><Link to="/products">Dated prices & material costs <ArrowRight className="size-4" /></Link></Button>
              <Button asChild variant="outline" className="w-full justify-between"><Link to="/production">Machines & routings <ArrowRight className="size-4" /></Link></Button>
            </div>
          </Panel>
        </aside>
      </div>
      <Sheet open={!!histFor} onOpenChange={(o) => !o && setHistFor(null)}>
        <SheetContent>
          <SheetHeader><SheetTitle>Change history</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-2 text-sm">
            {history.isLoading ? <LoadingBlock rows={3} /> : !history.data?.length ? <p className="text-muted-foreground">No earlier values.</p> :
              history.data.map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-md border p-2">
                  <div><div className="num font-medium">{String((h as { old_value?: number }).old_value ?? "")}</div><div className="text-xs text-muted-foreground">{new Date(h.changed_at).toLocaleString()}</div></div>
                  {editable && <Button size="sm" variant="outline" onClick={() => restore(Number((h as { old_value?: number }).old_value))}>Restore</Button>}
                </div>))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
