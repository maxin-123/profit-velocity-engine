import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Lock, Unlock, Plus, Trash2, Pencil, RotateCcw, GitCompare } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { duplicateScenario, resetToBase, type Scenario } from "@/lib/data";
import { PageHeader, GridTable, Th, Td, Confirm, EmptyState } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/scenarios/")({
  validateSearch: (s: Record<string, unknown>): { create?: boolean } => (s.create === true || s.create === "true" ? { create: true } : {}),
  head: () => ({ meta: [{ title: "Scenarios — AndaFlow" }, { name: "description", content: "Create, duplicate, lock and compare planning scenarios." }, { property: "og:title", content: "Scenarios — AndaFlow" }, { property: "og:description", content: "Create, duplicate, lock and compare planning scenarios." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Scenarios,
});

const TYPES = ["Actual", "Budget", "Forecast", "Simulation"] as const;

function Scenarios() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [dialog, setDialog] = useState<null | { mode: "create" | "duplicate" | "rename"; src?: Scenario }>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<Scenario["version_type"]>("Simulation");
  const [baseId, setBaseId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (search.create && ws.can("edit")) open("create"); }, [search.create]); // eslint-disable-line react-hooks/exhaustive-deps

  function open(mode: "create" | "duplicate" | "rename", src?: Scenario) {
    setDialog({ mode, src });
    setName(mode === "duplicate" ? `${src!.name} (copy)` : mode === "rename" ? src!.name : "");
    setType(src?.version_type ?? "Simulation");
    setBaseId(src?.id ?? ws.scenarios.find((s) => s.version_type === "Actual")?.id ?? ws.scenarios[0]?.id ?? "");
  }
  const refresh = () => qc.invalidateQueries();
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast.success(ok); refresh(); } catch (e) { toast.error((e as Error).message); }
  };

  async function submit() {
    if (name.trim().length < 2) return toast.error("Name must be at least 2 characters");
    setBusy(true);
    try {
      if (dialog?.mode === "rename") {
        const { error } = await supabase.from("scenarios").update({ name: name.trim() }).eq("id", dialog.src!.id);
        if (error) throw error;
      } else {
        const src = dialog?.mode === "duplicate" ? dialog.src! : ws.scenarios.find((s) => s.id === baseId);
        if (!src) throw new Error("Pick a base scenario");
        const s = await duplicateScenario(src, name.trim(), ws.userId, type);
        ws.setScenarioId(s.id);
      }
      toast.success("Saved"); setDialog(null); refresh();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div>
      <PageHeader title="Scenarios" description="Each scenario holds its own drivers — editing one never changes another."
        actions={<>
          <Button asChild variant="outline" size="sm"><Link to="/scenarios/compare"><GitCompare className="size-4" />Compare</Link></Button>
          {ws.can("edit") && <Button size="sm" onClick={() => open("create")}><Plus className="size-4" />New scenario</Button>}
        </>} />
      {!ws.scenarios.length ? <EmptyState title="No scenarios" description="Create a scenario from scratch or from a base case." /> : (
        <GridTable>
          <thead><tr><Th>Name</Th><Th>Version</Th><Th>Base case</Th><Th>Status</Th><Th>Updated</Th><Th right>Actions</Th></tr></thead>
          <tbody>
            {ws.scenarios.map((s) => {
              const base = ws.scenarios.find((x) => x.id === s.base_scenario_id);
              const canLock = ws.can("lock", s.created_by);
              return (
                <tr key={s.id} className="hover:bg-surface">
                  <Td><Link to="/scenarios/$id" params={{ id: s.id }} className="font-medium text-primary hover:underline">{s.name}</Link>
                    {s.id === ws.scenarioId && <Badge variant="secondary" className="ml-2">Active</Badge>}</Td>
                  <Td><Badge variant="outline">{s.version_type}</Badge></Td>
                  <Td className="text-muted-foreground">{base?.name ?? "—"}</Td>
                  <Td>{s.is_locked ? <span className="inline-flex items-center gap-1 text-warning"><Lock className="size-3" />Locked</span> : <span className="capitalize text-muted-foreground">{s.status}</span>}</Td>
                  <Td className="text-muted-foreground">{new Date(s.updated_at).toLocaleDateString()}</Td>
                  <Td right>
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" aria-label="Use as active scenario" title="Set active" onClick={() => { ws.setScenarioId(s.id); navigate({ to: "/dashboard" }); }}>▶</Button>
                      {ws.can("edit") && <>
                        <Button size="icon" variant="ghost" aria-label="Rename" title="Rename" disabled={s.is_locked} onClick={() => open("rename", s)}><Pencil className="size-4" /></Button>
                        <Button size="icon" variant="ghost" aria-label="Duplicate" title="Duplicate" onClick={() => open("duplicate", s)}><Copy className="size-4" /></Button>
                        <Confirm title="Reset to base case?" description={`All drivers in "${s.name}" will be overwritten with values from its base case.`} confirmLabel="Reset"
                          onConfirm={() => run(() => resetToBase(s), "Reset to base")}
                          trigger={<Button size="icon" variant="ghost" aria-label="Reset to base" title="Reset to base" disabled={s.is_locked || !s.base_scenario_id}><RotateCcw className="size-4" /></Button>} />
                      </>}
                      {canLock && <Button size="icon" variant="ghost" aria-label={s.is_locked ? "Unlock" : "Lock"} title={s.is_locked ? "Unlock" : "Lock"}
                        onClick={() => run(async () => { const { error } = await supabase.from("scenarios").update({ is_locked: !s.is_locked }).eq("id", s.id); if (error) throw error; }, s.is_locked ? "Unlocked" : "Locked")}>
                        {s.is_locked ? <Unlock className="size-4" /> : <Lock className="size-4" />}</Button>}
                      {ws.can("delete") && <Confirm title="Delete scenario?" description={`"${s.name}" and all its drivers will be permanently deleted.`} confirmLabel="Delete"
                        onConfirm={() => run(async () => { const { error } = await supabase.from("scenarios").delete().eq("id", s.id); if (error) throw error; }, "Deleted")}
                        trigger={<Button size="icon" variant="ghost" aria-label="Delete" title="Delete" disabled={s.is_locked}><Trash2 className="size-4 text-negative" /></Button>} />}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </GridTable>
      )}

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{dialog?.mode === "rename" ? "Rename scenario" : dialog?.mode === "duplicate" ? "Duplicate scenario" : "New scenario"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="sn">Name</Label><Input id="sn" value={name} onChange={(e) => setName(e.target.value)} /></div>
            {dialog?.mode !== "rename" && <>
              <div className="space-y-1.5"><Label>Version type</Label>
                <Select value={type} onValueChange={(v) => setType(v as Scenario["version_type"])}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
              {dialog?.mode === "create" && <div className="space-y-1.5"><Label>Base case (drivers are copied)</Label>
                <Select value={baseId} onValueChange={setBaseId}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{ws.scenarios.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>}
            </>}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDialog(null)}>Cancel</Button><Button onClick={submit} disabled={busy}>{busy ? "Saving…" : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
