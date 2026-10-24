import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { settingsQ, periodsQ, pk } from "@/lib/project";
import { buildPeriods, validateSetup, addMonths, type ReviewFrequency } from "@/lib/periods";
import { PageHeader, Panel, LoadingBlock, ErrorBanner } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

export const Route = createFileRoute("/_authenticated/setup")({
  head: () => ({ meta: [{ title: "Project Setup — AndaFlow" }, { name: "description", content: "Set review frequency, planning horizon and historic start for your model." }, { property: "og:title", content: "Project Setup — AndaFlow" }, { property: "og:description", content: "Set review frequency, planning horizon and historic start for your model." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Setup,
});

const STEPS = ["Review frequency", "Planning horizon", "Historic start", "Projection method", "Review & save"];
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };

function Setup() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const nav = useNavigate();
  const settings = useQuery(settingsQ), periods = useQuery(periodsQ);
  const [step, setStep] = useState(0);
  const [freq, setFreq] = useState<ReviewFrequency>("Monthly");
  const [horizon, setHorizon] = useState(12);
  const [forecastStart, setForecastStart] = useState(thisMonth());
  const [historicStart, setHistoricStart] = useState(addMonths(thisMonth(), -12));
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const s = settings.data;
    if (s) { setFreq(s.review_frequency as ReviewFrequency); setHorizon(s.horizon_months); setForecastStart(s.forecast_start); setHistoricStart(s.historic_start); }
  }, [settings.data]);
  if (settings.error || periods.error) return <ErrorBanner error={settings.error ?? periods.error} />;
  if (settings.isLoading || periods.isLoading) return <LoadingBlock />;
  const locked = (periods.data?.length ?? 0) > 0;
  const err = validateSetup(historicStart, forecastStart, horizon);
  const preview = err ? [] : buildPeriods(historicStart, forecastStart, horizon);
  const canEdit = ws.can("edit");
  const stepErr = step === 1 ? (horizon >= 1 && horizon <= 120 ? null : "Projection horizon must be 1–120 months") : step === 2 ? err : null;

  async function save() {
    if (err) return toast.error(err);
    setSaving(true);
    try {
      const { error } = await supabase.from("project_settings").upsert({ company_id: ws.company.id, review_frequency: freq, horizon_months: horizon, historic_start: historicStart, forecast_start: forecastStart, setup_completed: true }, { onConflict: "company_id" });
      if (error) throw error;
      const { error: e2 } = await supabase.rpc("generate_periods", { _company: ws.company.id });
      if (e2) throw e2;
      toast.success("Project setup saved");
      qc.invalidateQueries({ queryKey: pk.settings }); qc.invalidateQueries({ queryKey: pk.periods });
      nav({ to: "/products" });
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Project Setup" description={settings.data?.setup_completed ? "Your model is set up. You can extend the horizon or change the review frequency." : "Set up your model before entering data."} />
      <div className="mb-4 flex gap-1" aria-hidden>{STEPS.map((s, i) => <div key={s} className={`h-1 flex-1 rounded ${i <= step ? "bg-primary" : "bg-muted"}`} />)}</div>
      <Panel title={`Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`}>
        <div className="space-y-4 p-4">
          {step === 0 && <RadioGroup value={freq} onValueChange={(v) => setFreq(v as ReviewFrequency)} className="gap-3">
            {(["Monthly", "Quarterly", "Annual"] as const).map((f) => <Label key={f} className="flex items-center gap-2 font-normal"><RadioGroupItem value={f} />{f}</Label>)}
            <p className="text-xs text-muted-foreground">History is always captured monthly; reports roll up to this frequency.</p>
          </RadioGroup>}
          {step === 1 && <div className="space-y-1"><Label htmlFor="h">Number of months to project</Label>
            <Input id="h" type="number" min={1} max={120} value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className="w-40" /></div>}
          {step === 2 && <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="hs">Historic start (month)</Label>
              <Input id="hs" type="month" disabled={locked} value={historicStart.slice(0, 7)} onChange={(e) => setHistoricStart(`${e.target.value}-01`)} /></div>
            <div className="space-y-1"><Label htmlFor="fs">Forecast start (month)</Label>
              <Input id="fs" type="month" disabled={locked} value={forecastStart.slice(0, 7)} onChange={(e) => setForecastStart(`${e.target.value}-01`)} /></div>
            <p className="text-xs text-muted-foreground sm:col-span-2">{locked ? "Historic months are locked once created; only the horizon and frequency can change." : "At least 12 historic months are required before the forecast start."}</p>
          </div>}
          {step === 3 && <div className="space-y-2 text-sm">
            <p>Sales volumes are projected per product and per forecast year using one of: YOY growth, % growth from previous period, absolute amounts, or annual growth rate × monthly distribution %.</p>
            <p className="text-muted-foreground">You choose the method per product and year on the Drivers page. New scenarios default to annual growth rates.</p>
          </div>}
          {step === 4 && (err ? <p className="text-sm text-destructive">{err}</p> : <div className="space-y-2 text-sm">
            <p><b>{freq}</b> review · <b>{preview.filter((p) => p.kind === "historic").length}</b> historic months · <b>{horizon}</b> forecast months</p>
            <div className="flex flex-wrap gap-1">{preview.map((p) => <span key={p.start_date} className={`rounded px-1.5 py-0.5 text-xs ${p.kind === "historic" ? "bg-muted text-muted-foreground" : "bg-accent text-accent-foreground"}`}>{p.start_date.slice(0, 7)}</span>)}</div>
            <p className="text-xs text-muted-foreground">Grey = historic (frozen), highlighted = forecast.</p>
          </div>)}
          {stepErr && <p className="text-sm text-destructive">{stepErr}</p>}
          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => (step === 0 ? nav({ to: "/dashboard" }) : setStep(step - 1))}>{step === 0 ? "Cancel" : "Back"}</Button>
            {step < STEPS.length - 1
              ? <Button disabled={!!stepErr} onClick={() => setStep(step + 1)}>Next</Button>
              : <Button disabled={!!err || saving || !canEdit} onClick={save}>{saving ? "Saving…" : "Save"}</Button>}
          </div>
        </div>
      </Panel>
    </div>
  );
}
