import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { Plus, Pencil, Route as RouteIcon, Gauge, ClipboardList, FileBarChart, Download, AlertTriangle, Factory } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { productsQ } from "@/lib/data";
import { settingsQ, periodsQ, groupsQ, machinesQ, routingsQ, runsQ, pk, periodLabelOf } from "@/lib/project";
import { effectiveCycleTime, productLoad, setupExceedances, type CycleFormula } from "@/lib/production";
import { PageHeader, Panel, LoadingBlock, ErrorBanner, EmptyState, GridTable, Th, Td } from "@/components/kit";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exportPDF, exportXLSX } from "@/lib/export";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Tables } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/production")({
  head: () => ({ meta: [{ title: "Production — AndaFlow" }, { name: "description", content: "Machines, routings, setup limits, production actuals and constraint load reports." }, { property: "og:title", content: "Production — AndaFlow" }, { property: "og:description", content: "Machines, routings, setup limits, production actuals and constraint load reports." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Production,
});

const n0 = z.number({ invalid_type_error: "Enter a number" }).min(0, "Must be 0 or more");
const machineSchema = z.object({
  group_id: z.string().optional(), new_group: z.string().max(60).optional(), machine_type: z.string().max(60).optional(),
  machine_no: z.string().trim().min(1, "Required").max(30), name: z.string().trim().min(1, "Required").max(80),
  production_rate: n0, available_hours: n0,
}).refine((v) => !!v.group_id || !!v.new_group?.trim(), { message: "Pick a group or type a new one", path: ["group_id"] });
const runSchema = z.object({
  machine_id: z.string().min(1, "Required"), product_id: z.string().min(1, "Required"), run_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  minutes_run: n0.optional(), units: n0.optional(), setup_min: n0.optional(), actual_cycle_min: n0.optional(),
});

type Machine = Tables<"machines">; type Group = Tables<"machine_groups">; type RoutingRow = Tables<"routings">;

function Production() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const settings = useQuery(settingsQ), periods = useQuery(periodsQ), groups = useQuery(groupsQ), machines = useQuery(machinesQ),
    routings = useQuery(routingsQ), runs = useQuery(runsQ), products = useQuery(productsQ);
  const all = [settings, periods, groups, machines, routings, runs, products];
  const err = all.find((x) => x.error)?.error;
  if (err) return <ErrorBanner error={err} />;
  if (all.some((x) => x.isLoading)) return <LoadingBlock />;
  const s = settings.data;
  if (!s) return <EmptyState title="Project setup needed" description="Set up review frequency and periods first." action={<Button asChild><Link to="/setup">Open Project Setup</Link></Button>} />;
  const canEdit = ws.can("edit");
  const inv = (...k: (readonly unknown[])[]) => k.forEach((x) => qc.invalidateQueries({ queryKey: x }));
  const M = s.production_type === "Process" ? "Station" : "Machine";

  async function setType(t: "Discrete" | "Process") {
    const { error } = await supabase.from("project_settings").update({ production_type: t, production_type_set: true }).eq("id", s!.id);
    if (error) return toast.error(error.message);
    inv(pk.settings);
  }
  if (!s.production_type_set) return (
    <div className="max-w-xl"><PageHeader title="Production" description="First, choose your production type." />
      <div className="grid gap-4 sm:grid-cols-2">
        {(["Discrete", "Process"] as const).map((t) => <button key={t} disabled={!canEdit} onClick={() => setType(t)} className="rounded-lg border bg-card p-5 text-left hover:border-primary disabled:opacity-50">
          <div className="font-semibold">{t} manufacturing</div><p className="mt-1 text-xs text-muted-foreground">{t === "Discrete" ? "Distinct units made on machines." : "Continuous flow through stations."}</p></button>)}
      </div></div>);

  const ms = machines.data!, gs = groups.data!, ps = products.data!;
  const hasMachines = ms.length > 0;
  const groupTotals = gs.map((g) => ({ g, hrs: ms.filter((m) => m.group_id === g.id).reduce((a, m) => a + Number(m.available_hours), 0) }));
  const totalsBox = <div className="rounded-md border bg-muted/40 p-3 text-xs"><div className="mb-1 font-semibold">Total available time per group</div>
    {groupTotals.length ? groupTotals.map(({ g, hrs }) => <div key={g.id} className="flex justify-between"><span>{g.name}</span><span className="num">{num(hrs, 0)} hrs / period</span></div>) : <span className="text-muted-foreground">No groups yet</span>}</div>;

  return (
    <div className="space-y-4">
      <PageHeader title="Production" description={`${s.production_type} manufacturing · ${ms.length} ${M.toLowerCase()}s in ${gs.length} groups`} />
      {canEdit && <Panel title="Setup actions">
        <div className="flex flex-wrap gap-2 p-4">
          <FormDialog trigger={<Button size="sm"><Plus className="size-4" />Add {M}s</Button>} title={`Add ${M}`} schema={machineSchema} extra={totalsBox}
            defaults={{ group_id: gs[0]?.id ?? "", new_group: "", machine_type: "", machine_no: "", name: "", production_rate: 0, available_hours: 0 }}
            fields={[{ name: "group_id", label: `${M} group`, type: "select", options: gs.map((g) => ({ value: g.id, label: g.name })) },
              { name: "new_group", label: "…or create a new group", hint: "Similar machines share a group; its total available time is the capacity for that activity" },
              { name: "machine_type", label: `${M} type` }, { name: "machine_no", label: `${M} no.` }, { name: "name", label: `${M} name` },
              { name: "production_rate", label: "Production rate (units / hour)", type: "number" }, { name: "available_hours", label: "Available hours per period", type: "number" }]}
            onSubmit={async ({ group_id, new_group, ...v }) => {
              let gid = group_id;
              if (new_group?.trim()) {
                const { data, error } = await supabase.from("machine_groups").insert({ name: new_group.trim(), company_id: ws.company.id }).select().single();
                if (error) throw new Error(error.message.includes("duplicate") ? "Group already exists — pick it from the list" : error.message);
                gid = data.id;
              }
              const { error } = await supabase.from("machines").insert({ ...v, machine_type: v.machine_type || null, group_id: gid!, company_id: ws.company.id });
              if (error) throw new Error(error.message.includes("duplicate") ? `${M} no. already exists` : error.message);
              inv(pk.groups, pk.machines);
            }} />
          <EditMachine disabled={!hasMachines} M={M} machines={ms} groups={gs} onSaved={() => inv(pk.machines)} />
          <AssignProducts disabled={!hasMachines} M={M} machines={ms} groups={gs} products={ps} routings={routings.data!} companyId={ws.company.id} onSaved={() => inv(pk.routings)} />
          <SetupLimits disabled={!hasMachines} M={M} machines={ms} onSaved={() => inv(pk.machines)} />
          <FormDialog trigger={<Button size="sm" variant="outline" disabled={!hasMachines}><ClipboardList className="size-4" />Capture actuals</Button>} title="Capture production run" schema={runSchema}
            defaults={{ machine_id: "", product_id: "", run_date: new Date().toISOString().slice(0, 10), minutes_run: undefined, units: undefined, setup_min: undefined, actual_cycle_min: undefined }}
            fields={[{ name: "machine_id", label: M, type: "select", options: ms.map((m) => ({ value: m.id, label: `${m.machine_no} · ${m.name}` })) },
              { name: "product_id", label: "Product", type: "select", options: ps.map((p) => ({ value: p.id, label: `${p.sku} · ${p.name}` })) },
              { name: "run_date", label: "Run date (YYYY-MM-DD)" }, { name: "minutes_run", label: "Minutes run", type: "number" },
              { name: "units", label: "Units produced", type: "number" }, { name: "setup_min", label: "Actual setup time (min)", type: "number", hint: "Leave blank if not captured" },
              { name: "actual_cycle_min", label: "Actual cycle time (min / unit)", type: "number", hint: "Leave blank to use the target cycle" }]}
            onSubmit={async (v) => {
              const clean = (x?: number) => (x == null || Number.isNaN(x) ? null : x);
              const { error } = await supabase.from("production_runs").insert({ machine_id: v.machine_id, product_id: v.product_id, run_date: v.run_date, minutes_run: clean(v.minutes_run), units: clean(v.units), setup_min: clean(v.setup_min), actual_cycle_min: clean(v.actual_cycle_min), company_id: ws.company.id });
              if (error) throw new Error(error.message); inv(pk.runs);
            }} />
        </div>
        {!hasMachines && <p className="px-4 pb-4 text-xs text-muted-foreground">Add at least one {M.toLowerCase()} to enable editing and product assignment.</p>}
      </Panel>}
      <Reports M={M} machines={ms} groups={gs} products={ps} routings={routings.data!} runs={runs.data!} periods={periods.data!} formula={s.cycle_formula as CycleFormula} />
    </div>
  );
}

function EditMachine({ disabled, M, machines, groups, onSaved }: { disabled: boolean; M: string; machines: Machine[]; groups: Group[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [f, setF] = useState<Partial<Machine>>({});
  const [busy, setBusy] = useState(false);
  const pick = (v: string) => { setId(v); setF(machines.find((m) => m.id === v) ?? {}); };
  const invalid = !f.name?.trim() || !f.machine_no?.trim() || Number(f.available_hours) < 0 || Number(f.production_rate) < 0;
  async function save() {
    setBusy(true);
    const { error } = await supabase.from("machines").update({ name: f.name!, machine_no: f.machine_no!, machine_type: f.machine_type ?? null, group_id: f.group_id!, production_rate: Number(f.production_rate), available_hours: Number(f.available_hours) }).eq("id", id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${M} saved`); onSaved(); setOpen(false); setId("");
  }
  const field = (k: keyof Machine, label: string, type = "text") => <div className="space-y-1"><Label htmlFor={`em-${k}`}>{label}</Label>
    <Input id={`em-${k}`} type={type} value={String(f[k] ?? "")} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>;
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setId(""); }}>
      <DialogTrigger asChild><Button size="sm" variant="outline" disabled={disabled}><Pencil className="size-4" />Edit {M}s</Button></DialogTrigger>
      <DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Edit {M}</DialogTitle><DialogDescription>Select a {M.toLowerCase()} to edit its details.</DialogDescription></DialogHeader>
        <Select value={id} onValueChange={pick}><SelectTrigger aria-label={M}><SelectValue placeholder={`Choose ${M.toLowerCase()}…`} /></SelectTrigger>
          <SelectContent>{machines.map((m) => <SelectItem key={m.id} value={m.id}>{m.machine_no} · {m.name}</SelectItem>)}</SelectContent></Select>
        {id && <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label>Group</Label><Select value={f.group_id ?? ""} onValueChange={(v) => setF({ ...f, group_id: v })}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{groups.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select></div>
          {field("machine_type", "Type")}{field("machine_no", "No.")}{field("name", "Name")}
          {field("production_rate", "Production rate", "number")}{field("available_hours", "Available hours / period", "number")}
        </div>}
        <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={!id || invalid || busy} onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AssignProducts({ disabled, M, machines, groups, products, routings, companyId, onSaved }: { disabled: boolean; M: string; machines: Machine[]; groups: Group[]; products: Tables<"products">[]; routings: RoutingRow[]; companyId: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"new" | "edit">("new");
  const [pid, setPid] = useState("");
  const [grid, setGrid] = useState<Record<string, { seq: string; setup: string; cycle: string }>>({});
  const [busy, setBusy] = useState(false);
  const assigned = new Set(routings.map((r) => r.product_id));
  const choices = products.filter((p) => (mode === "new" ? !assigned.has(p.id) : assigned.has(p.id)));
  const ordered = groups.map((g) => ({ g, ms: machines.filter((m) => m.group_id === g.id) })).filter((x) => x.ms.length);
  const pickProduct = (v: string) => {
    setPid(v);
    setGrid(Object.fromEntries(routings.filter((r) => r.product_id === v).map((r) => [r.machine_id, { seq: String(r.sequence), setup: String(r.setup_min), cycle: String(r.cycle_min) }])));
  };
  const cell = (mid: string, k: "seq" | "setup" | "cycle") => (
    <input aria-label={`${k} ${mid}`} type="number" min={0} className="w-16 rounded border bg-background px-1 py-0.5 text-right text-xs" value={grid[mid]?.[k] ?? ""}
      onChange={(e) => setGrid({ ...grid, [mid]: { ...{ seq: "", setup: "", cycle: "" }, ...grid[mid], [k]: e.target.value } })} />);
  const used = Object.entries(grid).filter(([, v]) => v.seq !== "");
  const seqs = used.map(([, v]) => Number(v.seq));
  const invalid = !pid || !used.length || seqs.some((x) => !(x > 0) || !Number.isInteger(x)) || new Set(seqs).size !== seqs.length
    || used.some(([, v]) => Number(v.cycle) < 0 || Number(v.setup) < 0 || v.cycle === "");
  async function save() {
    setBusy(true);
    try {
      const keep = used.map(([mid]) => mid);
      const drop = routings.filter((r) => r.product_id === pid && !keep.includes(r.machine_id)).map((r) => r.id);
      if (drop.length) { const { error } = await supabase.from("routings").delete().in("id", drop); if (error) throw error; }
      const { error } = await supabase.from("routings").upsert(used.map(([mid, v]) => ({ company_id: companyId, product_id: pid, machine_id: mid, sequence: Number(v.seq), setup_min: Number(v.setup || 0), cycle_min: Number(v.cycle) })), { onConflict: "product_id,machine_id" });
      if (error) throw error;
      toast.success("Routing saved"); onSaved(); setOpen(false); setPid(""); setGrid({});
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setPid(""); setGrid({}); } }}>
      <DialogTrigger asChild><Button size="sm" variant="outline" disabled={disabled}><RouteIcon className="size-4" />Assign Products to Process</Button></DialogTrigger>
      <DialogContent className="max-w-[95vw] sm:max-w-5xl"><DialogHeader><DialogTitle>Assign product to process</DialogTitle>
        <DialogDescription>Enter the routing sequence, target setup time (min) and run cycle time (min/unit) for each {M.toLowerCase()} the product uses. Leave the sequence blank for unused {M.toLowerCase()}s.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Select value={mode} onValueChange={(v) => { setMode(v as "new" | "edit"); setPid(""); setGrid({}); }}><SelectTrigger className="w-44" aria-label="Assignment mode"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="new">New assignment</SelectItem><SelectItem value="edit">Edit assignment</SelectItem></SelectContent></Select>
          <Select value={pid} onValueChange={pickProduct}><SelectTrigger className="w-72" aria-label="Product"><SelectValue placeholder={choices.length ? "Choose product…" : "No products available"} /></SelectTrigger>
            <SelectContent>{choices.map((p) => <SelectItem key={p.id} value={p.id}>{p.sku} · {p.name}</SelectItem>)}</SelectContent></Select>
        </div>
        {pid && <div className="overflow-x-auto"><table className="text-xs">
          <thead><tr><th className="border p-1" />{ordered.map(({ g, ms }) => <th key={g.id} colSpan={ms.length} className="border bg-muted p-1 text-center">{g.name}</th>)}</tr>
            <tr><th className="border p-1" />{ordered.flatMap(({ ms }) => ms.map((m) => <th key={m.id} className="border p-1 font-normal">{m.machine_no}<div className="text-muted-foreground">{m.name}</div></th>))}</tr></thead>
          <tbody>{([["seq", "Routing"], ["setup", "Setup Time"], ["cycle", "Cycle Time (run)"]] as const).map(([k, label]) => (
            <tr key={k}><th className="border p-1 text-left font-medium">{label}</th>{ordered.flatMap(({ ms }) => ms.map((m) => <td key={m.id} className="border p-1">{cell(m.id, k)}</td>))}</tr>))}</tbody>
        </table>
          {invalid && used.length > 0 && <p className="mt-2 text-xs text-destructive">Sequences must be unique whole numbers above 0, and each used {M.toLowerCase()} needs a cycle time.</p>}
        </div>}
        <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={invalid || busy} onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SetupLimits({ disabled, M, machines, onSaved }: { disabled: boolean; M: string; machines: Machine[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<Record<string, { t: string; u: string }>>({});
  const [busy, setBusy] = useState(false);
  const init = () => setV(Object.fromEntries(machines.map((m) => [m.id, { t: String(m.target_setup_min), u: String(m.upper_setup_min) }])));
  const bad = Object.values(v).some((x) => Number(x.t) < 0 || Number(x.u) < 0 || (Number(x.u) > 0 && Number(x.u) < Number(x.t)));
  async function save() {
    setBusy(true);
    try {
      for (const m of machines) {
        const x = v[m.id]; if (!x) continue;
        if (Number(x.t) !== Number(m.target_setup_min) || Number(x.u) !== Number(m.upper_setup_min)) {
          const { error } = await supabase.from("machines").update({ target_setup_min: Number(x.t), upper_setup_min: Number(x.u) }).eq("id", m.id);
          if (error) throw error;
        }
      }
      toast.success("Setup limits saved"); onSaved(); setOpen(false);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) init(); }}>
      <DialogTrigger asChild><Button size="sm" variant="outline" disabled={disabled}><Gauge className="size-4" />Setup limits</Button></DialogTrigger>
      <DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>Setup limits</DialogTitle><DialogDescription>Target setup time and the maximum allowed (upper limit), in minutes.</DialogDescription></DialogHeader>
        <div className="max-h-[50vh] space-y-2 overflow-auto">{machines.map((m) => (
          <div key={m.id} className="grid grid-cols-[1fr_6rem_6rem] items-center gap-2 text-sm"><span>{m.machine_no} · {m.name}</span>
            <Input aria-label={`Target ${m.name}`} type="number" min={0} value={v[m.id]?.t ?? ""} onChange={(e) => setV({ ...v, [m.id]: { ...v[m.id], t: e.target.value } })} />
            <Input aria-label={`Upper ${m.name}`} type="number" min={0} value={v[m.id]?.u ?? ""} onChange={(e) => setV({ ...v, [m.id]: { ...v[m.id], u: e.target.value } })} /></div>))}
          <div className="grid grid-cols-[1fr_6rem_6rem] text-xs text-muted-foreground"><span /><span>Target</span><span>Upper limit</span></div>
        </div>
        {bad && <p className="text-xs text-destructive">Values must be 0 or more, and the upper limit can't be below the target.</p>}
        <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={bad || busy} onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Reports({ M, machines, groups, products, routings, runs, periods, formula }: { M: string; machines: Machine[]; groups: Group[]; products: Tables<"products">[]; routings: RoutingRow[]; runs: Tables<"production_runs">[]; periods: Tables<"periods">[]; formula: CycleFormula }) {
  const months = periods.filter((p) => p.kind === "historic");
  const lastWithRuns = months.filter((p) => runs.some((r) => r.run_date >= p.start_date && r.run_date <= p.end_date)).at(-1);
  const [kind, setKind] = useState<"load" | "setup">("load");
  const [product, setProduct] = useState("all");
  const [month, setMonth] = useState(lastWithRuns?.id ?? months.at(-1)?.id ?? "");
  const [gen, setGen] = useState<{ kind: "load" | "setup"; product: string; month: string } | null>(null);
  const period = periods.find((p) => p.id === gen?.month);
  const inMonth = useMemo(() => (period ? runs.filter((r) => r.run_date >= period.start_date && r.run_date <= period.end_date) : []), [runs, period]);
  const mName = (id: string) => { const m = machines.find((x) => x.id === id); return m ? `${m.machine_no} · ${m.name}` : "—"; };
  const label = period ? periodLabelOf(period) : "";

  const loadTables = useMemo(() => {
    if (!gen || gen.kind !== "load") return [];
    const list = gen.product === "all" ? products.filter((p) => routings.some((r) => r.product_id === p.id)) : products.filter((p) => p.id === gen.product);
    return list.map((p) => {
      const pr = inMonth.filter((r) => r.product_id === p.id);
      const route = routings.filter((r) => r.product_id === p.id).map((r) => {
        const mr = pr.filter((x) => x.machine_id === r.machine_id);
        const effs = mr.map((x) => effectiveCycleTime({ targetCycle: Number(r.cycle_min), actualCycle: x.actual_cycle_min == null ? null : Number(x.actual_cycle_min), setupMin: x.setup_min == null ? null : Number(x.setup_min), minutesRun: x.minutes_run == null ? null : Number(x.minutes_run), units: x.units == null ? null : Number(x.units) }, formula));
        const cycle = effs.length ? effs.reduce((a, b) => a + b, 0) / effs.length : Number(r.cycle_min);
        const setupTotal = mr.reduce((a, x) => a + Number(x.setup_min ?? r.setup_min), 0);
        return { machineId: r.machine_id, sequence: r.sequence, cycleMin: cycle, setupMin: mr.length ? setupTotal : Number(r.setup_min) };
      });
      const volume = Math.max(0, ...route.map((r) => pr.filter((x) => x.machine_id === r.machineId).reduce((a, x) => a + Number(x.units ?? 0), 0)));
      return { p, rows: productLoad(route, volume, machines.map((m) => ({ id: m.id, name: mName(m.id), availableHours: Number(m.available_hours) }))) };
    });
  }, [gen, inMonth, products, routings, machines, formula]);

  const exceed = useMemo(() => {
    if (!gen || gen.kind !== "setup") return [];
    const upper = Object.fromEntries(machines.map((m) => [m.id, Number(m.upper_setup_min)]));
    return setupExceedances(inMonth.map((r) => ({ ...r, machineId: r.machine_id, setupMin: r.setup_min == null ? null : Number(r.setup_min) })), upper);
  }, [gen, inMonth, machines]);
  const exceedByMachine = machines.map((m) => ({ m, list: exceed.filter((r) => r.machine_id === m.id) })).filter((x) => x.list.length);

  const loadRows = () => loadTables.map(({ p, rows }) => ({ heading: `${p.sku} · ${p.name}`, rows: rows.map((r) => ({ "Work Centre": r.name, "Cycle Time (min/unit)": r.cycleMin.toFixed(2), Volume: r.volume, "Run Load (hrs)": r.runLoadHrs.toFixed(1), "Setups (hrs)": r.setupHrs.toFixed(1), "Total Load": r.totalLoadHrs.toFixed(1), "Available Hrs": r.availableHrs, "Load %": r.loadPct == null ? "—" : `${(r.loadPct * 100).toFixed(1)}%${r.isConstraint ? " (constraint)" : ""}` })) }));
  const setupRows = () => [{ heading: `Setup limit exceeded · ${label}`, rows: exceedByMachine.flatMap(({ m, list }) => list.map((r) => ({ [M]: mName(m.id), Product: products.find((p) => p.id === r.product_id)?.sku ?? "", Date: r.run_date, "Setup (min)": Number(r.setup_min), "Upper limit": Number(m.upper_setup_min), "Over by": Number(r.setup_min) - Number(m.upper_setup_min) }))) }];

  return (
    <>
      <Panel title="Reports">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <Select value={kind} onValueChange={(v) => setKind(v as "load" | "setup")}><SelectTrigger className="w-64" aria-label="Report"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="load">Production load report</SelectItem><SelectItem value="setup">Setup limit exceeded</SelectItem></SelectContent></Select>
          {kind === "load" && <Select value={product} onValueChange={setProduct}><SelectTrigger className="w-56" aria-label="Product"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All products</SelectItem>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.sku} · {p.name}</SelectItem>)}</SelectContent></Select>}
          <Select value={month} onValueChange={setMonth}><SelectTrigger className="w-40" aria-label="Month"><SelectValue placeholder="Month" /></SelectTrigger>
            <SelectContent>{months.map((p) => <SelectItem key={p.id} value={p.id}>{periodLabelOf(p)}</SelectItem>)}</SelectContent></Select>
          <Button disabled={!month} onClick={() => setGen({ kind, product, month })}><FileBarChart className="size-4" />Generate Report</Button>
          {gen && <><Button variant="outline" size="sm" onClick={() => { const t = gen.kind === "load" ? loadRows() : setupRows(); exportPDF(gen.kind === "load" ? `Production load report · ${label}` : `Setup limit report · ${label}`, t, `production-${gen.kind}-${label}`); }}><Download className="size-4" />PDF</Button>
            <Button variant="outline" size="sm" onClick={() => { const t = gen.kind === "load" ? loadRows() : setupRows(); exportXLSX(Object.fromEntries(t.map((x, i) => [x.heading?.replace(/[^\w ]/g, "").slice(0, 28) || `Sheet${i}`, x.rows])), `production-${gen.kind}-${label}`); }}><Download className="size-4" />Excel</Button></>}
        </div>
      </Panel>
      {!gen ? <EmptyState title="No report generated" description="Choose a report and month, then click Generate Report." /> :
        gen.kind === "load" ? (loadTables.length ? loadTables.map(({ p, rows }) => (
          <Panel key={p.id} title={`${p.sku} · ${p.name} · ${label}`} bodyClass="p-0">
            <GridTable><thead><tr><Th>Work Centre</Th><Th right>Cycle Time (min/unit)</Th><Th right>Volume</Th><Th right>Run Load (hrs)</Th><Th right>Setups (hrs)</Th><Th right>Total Load</Th><Th right>Available Hrs</Th><Th right>Load %</Th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.machineId} className={cn(r.isConstraint && "bg-accent font-semibold")}>
                <Td>{r.name}{r.isConstraint && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">Constraint</span>}</Td>
                <Td right className="num">{num(r.cycleMin, 2)}</Td><Td right className="num">{num(r.volume, 0)}</Td><Td right className="num">{num(r.runLoadHrs, 1)}</Td>
                <Td right className="num">{num(r.setupHrs, 1)}</Td><Td right className="num">{num(r.totalLoadHrs, 1)}</Td><Td right className="num">{num(r.availableHrs, 0)}</Td>
                <Td right className={cn("num", r.over && "text-destructive")}>{r.loadPct == null ? "—" : `${num(r.loadPct * 100, 1)}%`}{r.over && <AlertTriangle className="ml-1 inline size-3.5" />}</Td></tr>)}</tbody></GridTable>
          </Panel>)) : <EmptyState title="No routed products" description={`Assign products to ${M.toLowerCase()}s first.`} />)
        : (exceedByMachine.length ? <Panel title={`${M}s over their setup upper limit · ${label}`} bodyClass="p-0">
            <GridTable><thead><tr><Th>{M}</Th><Th>Product</Th><Th>Date</Th><Th right>Setup (min)</Th><Th right>Upper limit</Th><Th right>Over by</Th></tr></thead>
              <tbody>{exceedByMachine.flatMap(({ m, list }) => list.map((r) => <tr key={r.id}><Td>{mName(m.id)}</Td><Td>{products.find((p) => p.id === r.product_id)?.sku}</Td><Td>{r.run_date}</Td>
                <Td right className="num">{num(Number(r.setup_min), 0)}</Td><Td right className="num">{num(Number(m.upper_setup_min), 0)}</Td><Td right className="num text-destructive">{num(Number(r.setup_min) - Number(m.upper_setup_min), 0)}</Td></tr>))}</tbody></GridTable>
          </Panel> : <EmptyState title="All setups within limits" description={`No ${M.toLowerCase()} exceeded its upper setup limit in ${label}.`} />)}
      <p className="text-xs text-muted-foreground"><Factory className="mr-1 inline size-3" />Cycle time per {M.toLowerCase()} = average effective cycle time of the month's runs ({formula === "run_time" ? "cycle + setup ÷ run time" : "cycle + setup ÷ units"}), or the target cycle when no runs were captured. Volume = units produced that month. Load % = Total Load ÷ Available Hrs.</p>
    </>
  );
}
