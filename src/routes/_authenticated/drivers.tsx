import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { History, RotateCcw, Save } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { driversQ, productsQ, materialsQ, loadModels, persistResults, type Driver } from "@/lib/data";
import { PageHeader, GridTable, Th, Td, LoadingBlock, ErrorBanner, LockedBanner, EmptyState, Confirm } from "@/components/kit";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { num, periodLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/drivers")({
  head: () => ({ meta: [{ title: "Drivers & Assumptions — AndaFlow" }, { name: "description", content: "Edit price, cost, volume, mix, inflation/FX and overhead drivers." }, { property: "og:title", content: "Drivers & Assumptions — AndaFlow" }, { property: "og:description", content: "Edit price, cost, volume, mix, inflation/FX and overhead drivers." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Drivers,
});

const TABS = [
  { key: "price", label: "Selling price", cats: ["price"], help: "% change applied on top of each product's list price." },
  { key: "material_cost", label: "Material cost", cats: ["material_cost"], help: "% change applied on top of each material's base cost." },
  { key: "volume", label: "Volume", cats: ["volume"], help: "Total units per period, allocated to products by mix %." },
  { key: "mix", label: "Mix", cats: ["mix"], help: "Share of total volume per product. Must sum to 100%." },
  { key: "infl", label: "Inflation / FX", cats: ["inflation", "fx"], help: "Annual inflation % per material and FX rate per currency into company currency." },
  { key: "overhead", label: "Overhead", cats: ["overhead"], help: "Operating expense per period." },
  { key: "wc", label: "Working capital", cats: ["working_capital"], help: "Days used for the balance sheet: AR = revenue × DSO/30, Inventory = materials × DIO/30, AP = materials × DPO/30." },
] as const;
const VERSIONS = ["Actual", "Budget", "Forecast", "Simulation"] as const;

function validate(d: Driver, v: number): string | null {
  if (!Number.isFinite(v)) return "Enter a number";
  if (d.category === "price" || d.category === "material_cost") return v < -90 || v > 500 ? "Between −90% and 500%" : null;
  if (d.category === "fx") return v <= 0 || v > 1000 ? "Rate must be > 0" : null;
  if (d.category === "working_capital") return v < 0 || v > 365 ? "Between 0 and 365 days" : null;
  if (d.category === "inflation") return v < -50 || v > 200 ? "Between −50% and 200%" : null;
  return v < 0 ? "No negatives" : null;
}

function Drivers() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("price");
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [histFor, setHistFor] = useState<Driver | null>(null);
  const [saving, setSaving] = useState(false);
  const drivers = useQuery(driversQ(ws.scenarioId));
  const products = useQuery(productsQ);
  const materials = useQuery(materialsQ);
  const history = useQuery({
    queryKey: ["driver_versions", histFor?.id],
    enabled: !!histFor,
    queryFn: async () => { const { data, error } = await supabase.from("driver_versions").select("*").eq("driver_id", histFor!.id).order("changed_at", { ascending: false }); if (error) throw error; return data; },
  });
  const locked = !!ws.scenario?.is_locked;
  const editable = ws.can("edit") && !locked;
  const t = TABS.find((x) => x.key === tab)!;

  if (drivers.error) return <ErrorBanner error={drivers.error} />;
  if (drivers.isLoading || !drivers.data) return <LoadingBlock />;

  const entityName = (d: Driver) => {
    if (d.period) return periodLabel(d.period, ws.company.fiscal_year_start);
    if (d.category === "fx") return d.key;
    if (d.category === "working_capital") return ({ dso: "DSO — days sales outstanding (receivables)", dio: "DIO — days inventory outstanding", dpo: "DPO — days payables outstanding" } as Record<string, string>)[d.key] ?? d.key;
    const p = products.data?.find((x) => x.id === d.entity_id);
    if (p) return `${p.sku} · ${p.name}`;
    const m = materials.data?.find((x) => x.id === d.entity_id);
    return m ? `${m.code} · ${m.name}${d.category === "inflation" ? ` (${m.currency})` : ""}` : d.key;
  };
  const rows = drivers.data.filter((d) => (t.cats as readonly string[]).includes(d.category))
    .sort((a, b) => a.category.localeCompare(b.category) || (a.period ?? 0) - (b.period ?? 0) || entityName(a).localeCompare(entityName(b)));
  const valueOf = (d: Driver) => (edits[d.id] ?? String(d.value));
  const errors = Object.fromEntries(drivers.data.filter((d) => edits[d.id] != null).map((d) => [d.id, validate(d, Number(edits[d.id]))]).filter(([, e]) => e));
  const mixRows = drivers.data.filter((d) => d.category === "mix");
  const mixSum = mixRows.reduce((a, d) => a + Number(valueOf(d)), 0);
  const mixBad = Math.abs(mixSum - 100) > 0.01;
  const dirty = Object.keys(edits).length > 0;

  async function save() {
    if (Object.keys(errors).length) return toast.error("Fix the highlighted values first");
    if (mixBad) return toast.error(`Mix must sum to 100% (currently ${num(mixSum, 2)}%)`);
    setSaving(true);
    try {
      for (const [id, v] of Object.entries(edits)) {
        const { error } = await supabase.from("drivers").update({ value: Number(v) }).eq("id", id);
        if (error) throw error;
      }
      const res = await loadModels([ws.scenarioId]);
      await persistResults(ws.scenarioId, ws.company.id, res[ws.scenarioId]);
      setEdits({});
      await qc.invalidateQueries();
      toast.success("Drivers saved — PV, statements and dashboard updated");
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  }

  async function restore(value: number) {
    if (!histFor) return;
    const { error } = await supabase.from("drivers").update({ value }).eq("id", histFor.id);
    if (error) return toast.error(error.message);
    const res = await loadModels([ws.scenarioId]);
    await persistResults(ws.scenarioId, ws.company.id, res[ws.scenarioId]);
    toast.success("Value restored");
    setHistFor(null);
    qc.invalidateQueries();
  }

  const versionScenarios = (v: string) => ws.scenarios.filter((s) => s.version_type === v);

  return (
    <div>
      <PageHeader title="Drivers & Assumptions" description={t.help}
        actions={<>
          <Select value={ws.scenario?.version_type} onValueChange={(v) => { const s = versionScenarios(v)[0]; if (s) ws.setScenarioId(s.id); else toast.info(`No ${v} scenario yet`); }}>
            <SelectTrigger className="h-9 w-40" aria-label="Version"><SelectValue /></SelectTrigger>
            <SelectContent>{VERSIONS.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent>
          </Select>
          {editable && <>
            <Button size="sm" variant="outline" disabled={!dirty} onClick={() => setEdits({})}>Discard</Button>
            <Button size="sm" onClick={save} disabled={!dirty || saving}><Save className="size-4" />{saving ? "Saving…" : "Save changes"}</Button>
          </>}
        </>} />
      {locked && <LockedBanner />}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="mb-4">
        <TabsList className="h-auto flex-wrap">{TABS.map((x) => <TabsTrigger key={x.key} value={x.key}>{x.label}</TabsTrigger>)}</TabsList>
      </Tabs>
      {tab === "mix" && (
        <div className={cn("mb-3 inline-flex rounded-md px-3 py-1.5 text-sm font-medium", mixBad ? "bg-negative-soft text-negative" : "bg-positive-soft text-positive")} role="status">
          Mix total: {num(mixSum, 2)}% {mixBad ? "— must equal 100%" : "✓"}
        </div>)}
      {!rows.length ? <EmptyState title="No drivers in this category" action={tab === "wc" && editable ? <Button size="sm" onClick={async () => { const { error } = await supabase.from("drivers").insert([["dso", 45], ["dio", 30], ["dpo", 35]].map(([key, value]) => ({ company_id: ws.company.id, scenario_id: ws.scenarioId, category: "working_capital", key: key as string, value: value as number, unit: "days" }))); if (error) toast.error(error.message); else qc.invalidateQueries(); }}>Add working-capital drivers</Button> : undefined} /> : (
        <GridTable>
          <thead><tr><Th>{tab === "volume" || tab === "overhead" ? "Period" : "Item"}</Th>{tab === "infl" && <Th>Type</Th>}<Th right>Value</Th><Th>Unit</Th><Th right>History</Th></tr></thead>
          <tbody>{rows.map((d) => (
            <tr key={d.id} className={cn(edits[d.id] != null && "bg-accent/50")}>
              <Td className="font-medium">{entityName(d)}</Td>
              {tab === "infl" && <Td className="text-muted-foreground">{d.category === "fx" ? "FX rate" : "Inflation"}</Td>}
              <Td right>
                {editable ? (
                  <div>
                    <Input type="number" step="any" aria-label={`Value for ${entityName(d)}`} aria-invalid={!!errors[d.id]}
                      className={cn("ml-auto h-7 w-32 text-right text-sm num", errors[d.id] && "border-negative")} value={valueOf(d)}
                      onChange={(e) => setEdits((cur) => { const n = { ...cur }; if (e.target.value === String(d.value)) delete n[d.id]; else n[d.id] = e.target.value; return n; })} />
                    {errors[d.id] && <div className="mt-0.5 text-xs text-negative">{errors[d.id]}</div>}
                  </div>) : <span className="num">{num(Number(d.value), 2)}</span>}
              </Td>
              <Td className="text-muted-foreground">{d.unit}</Td>
              <Td right><Button size="icon" variant="ghost" aria-label="Change history" onClick={() => setHistFor(d)}><History className="size-4" /></Button></Td>
            </tr>))}</tbody>
        </GridTable>)}

      <Sheet open={!!histFor} onOpenChange={(o) => !o && setHistFor(null)}>
        <SheetContent>
          <SheetHeader><SheetTitle>History · {histFor && entityName(histFor)}</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-2 px-4">
            {history.isLoading ? <LoadingBlock rows={2} /> : !history.data?.length ? <p className="text-sm text-muted-foreground">No changes yet.</p> :
              history.data.map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-md border p-3 text-sm">
                  <div><div className="num"><span className="text-muted-foreground line-through">{num(Number(h.old_value), 2)}</span> → <b>{num(Number(h.new_value), 2)}</b></div>
                    <div className="text-xs text-muted-foreground">{new Date(h.changed_at).toLocaleString()}</div></div>
                  {editable && <Confirm title="Restore prior value?" description={`Set this driver back to ${h.old_value}.`} confirmLabel="Restore" destructive={false} onConfirm={() => restore(Number(h.old_value))}
                    trigger={<Button size="sm" variant="outline"><RotateCcw className="size-3.5" />Restore</Button>} />}
                </div>))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
