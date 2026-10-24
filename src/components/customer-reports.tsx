import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Cell, Legend } from "recharts";
import { Download, FileBarChart, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/components/workspace";
import { productsQ } from "@/lib/data";
import { periodsQ, routingsQ } from "@/lib/project";
import { customerStats, topBy, belowAveragePV, pareto, overallPV, type CustomerStat } from "@/lib/customers";
import { entityColors } from "@/lib/sales-chart";
import { Panel, EmptyState, GridTable, Th, Td, LoadingBlock, ErrorBanner } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { money, num } from "@/lib/format";
import { exportPDF, exportXLSX, type Row } from "@/lib/export";

type Kind = "top_revenue" | "top_throughput" | "below_pv" | "pareto" | "topo";
const KINDS: Record<Kind, string> = { top_revenue: "Top 10 customers by revenue", top_throughput: "Top 10 customers by total throughput", below_pv: "Largest customers below average profit velocity", pareto: "Pareto chart (revenue)", topo: "TOPO bubble chart" };
const tick = { fontSize: 11, fill: "var(--color-muted-foreground)" };

export function CustomerReports() {
  const customers = useQuery({ queryKey: ["customers"], queryFn: async () => { const { data, error } = await supabase.from("customers").select("*").order("name"); if (error) throw error; return data; } });
  const invoices = useQuery({ queryKey: ["invoice_lines"], queryFn: async () => { const { data, error } = await supabase.from("invoice_lines").select("*").order("invoice_date", { ascending: false }).limit(5000); if (error) throw error; return data; } });
  const costs = useQuery({ queryKey: ["historic_material_cost"], queryFn: async () => { const { data, error } = await supabase.from("product_material_cost").select("product_id,period_id,material_cost").is("scenario_id", null); if (error) throw error; return data; } });
  const periods = useQuery(periodsQ), routings = useQuery(routingsQ), products = useQuery(productsQ);
  const [kind, setKind] = useState<Kind>("top_revenue");
  const [gen, setGen] = useState<Kind | null>(null);
  const all = [customers, invoices, costs, periods, routings, products];

  const stats = useMemo(() => {
    if (!invoices.data || !costs.data || !periods.data || !routings.data) return [];
    const periodOf = (iso: string) => periods.data!.find((p) => iso.slice(0, 10) >= p.start_date && iso.slice(0, 10) <= p.end_date)?.id;
    const cyc: Record<string, number> = {};
    routings.data.forEach((r) => { cyc[r.product_id] = Math.max(cyc[r.product_id] ?? 0, Number(r.cycle_min)); });
    const lastCost: Record<string, number> = {};
    return customerStats(invoices.data.map((l) => {
      const pid = periodOf(l.invoice_date);
      const c = costs.data!.find((x) => x.product_id === l.product_id && x.period_id === pid)?.material_cost;
      if (c != null) lastCost[l.product_id] = Number(c);
      return { customerId: l.customer_id, productId: l.product_id, quantity: Number(l.quantity), unitPrice: Number(l.unit_price), materialCost: Number(c ?? lastCost[l.product_id] ?? 0), constraintMin: cyc[l.product_id] ?? 0 };
    }));
  }, [invoices.data, costs.data, periods.data, routings.data]);

  const err = all.find((x) => x.error)?.error;
  if (err) return <ErrorBanner error={err} />;
  if (all.some((x) => x.isLoading)) return <LoadingBlock />;
  const cust = (id: string) => customers.data!.find((c) => c.id === id);
  const colors = entityColors(customers.data!.map((c) => c.id));
  const avg = overallPV(stats);
  const table = (list: CustomerStat[]): Row[] => list.map((s, i) => ({ "#": i + 1, "Customer ID": cust(s.id)?.customer_code ?? "", Customer: cust(s.id)?.name ?? "", Sector: cust(s.id)?.sector ?? "", Revenue: Math.round(s.revenue), "Total throughput": Math.round(s.throughput), "Avg PV (per constraint min)": s.pv == null ? "—" : s.pv.toFixed(2) }));
  const rows = gen === "top_revenue" ? table(topBy(stats, "revenue")) : gen === "top_throughput" ? table(topBy(stats, "throughput")) : gen === "below_pv" ? table(belowAveragePV(stats).list)
    : gen === "pareto" ? pareto(stats).map((p) => ({ Customer: cust(p.id)?.name ?? "", Revenue: Math.round(p.value), "Cumulative %": p.cumulativePct.toFixed(1) }))
    : gen === "topo" ? table([...stats].sort((a, b) => b.throughput - a.throughput)) : [];
  const par = pareto(stats).map((p) => ({ name: cust(p.id)?.name ?? "", value: p.value, cum: p.cumulativePct }));
  const topo = stats.map((s) => ({ id: s.id, name: cust(s.id)?.name ?? "", x: s.revenue, y: s.pv ?? 0, z: s.throughput }));

  return (
    <div className="space-y-4">
      <Panel title="Customer reports & charts" actions={<NewInvoice customers={customers.data!} products={products.data!} periods={periods.data!} />}>
        <div className="flex flex-wrap items-center gap-2 p-4">
          <Select value={kind} onValueChange={(v) => setKind(v as Kind)}><SelectTrigger className="h-9 w-80" aria-label="Customer report"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(KINDS) as Kind[]).map((k) => <SelectItem key={k} value={k}>{KINDS[k]}</SelectItem>)}</SelectContent></Select>
          <Button onClick={() => setGen(kind)}><FileBarChart className="size-4" />Generate Report</Button>
          {gen && <><Button size="sm" variant="outline" onClick={() => exportPDF(KINDS[gen], [{ rows }], KINDS[gen])}><Download className="size-4" />PDF</Button>
            <Button size="sm" variant="outline" onClick={() => exportXLSX({ Report: rows }, KINDS[gen])}><Download className="size-4" />Excel</Button></>}
        </div>
      </Panel>
      {!gen ? <EmptyState title="No customer report generated" description="Choose a report or chart and click Generate Report." /> : <>
        {gen === "pareto" && <Panel title="Pareto — customer revenue" hint="Bars: revenue per customer (largest first). Line: cumulative % of total revenue.">
          <div className="h-80"><ResponsiveContainer><ComposedChart data={par}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" /><XAxis dataKey="name" tick={tick} interval={0} angle={-20} textAnchor="end" height={60} />
            <YAxis yAxisId="l" tick={tick} tickFormatter={(v) => money(v, true)} width={64} /><YAxis yAxisId="r" orientation="right" domain={[0, 100]} tick={tick} tickFormatter={(v) => `${v}%`} />
            <Tooltip formatter={(v: number, n) => (n === "Cumulative %" ? `${v.toFixed(1)}%` : money(v))} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar yAxisId="l" dataKey="value" name="Revenue" fill="var(--color-chart-1)" />
            <Line yAxisId="r" dataKey="cum" name="Cumulative %" stroke="var(--color-chart-4)" strokeWidth={2} />
          </ComposedChart></ResponsiveContainer></div></Panel>}
        {gen === "topo" && <Panel title="TOPO bubble chart" hint={`X: revenue · Y: average profit velocity (throughput per constraint minute; overall ${avg.toFixed(2)}) · Bubble size: total throughput`}>
          <div className="h-96"><ResponsiveContainer><ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
            <XAxis type="number" dataKey="x" name="Revenue" tick={tick} tickFormatter={(v) => money(v, true)} />
            <YAxis type="number" dataKey="y" name="Profit velocity" tick={tick} tickFormatter={(v) => v.toFixed(1)} width={50} />
            <ZAxis type="number" dataKey="z" range={[80, 1600]} name="Total throughput" />
            <Tooltip content={({ payload }) => { const p = payload?.[0]?.payload as (typeof topo)[number] | undefined; return p ? <div className="rounded-md border bg-popover p-2 text-xs shadow"><div className="font-semibold">{p.name}</div><div>Revenue {money(p.x)}</div><div>Total throughput {money(p.z)}</div><div>Avg PV {p.y.toFixed(2)} / constraint min</div></div> : null; }} />
            <Scatter data={topo}>{topo.map((t) => <Cell key={t.id} fill={colors[t.id]} fillOpacity={0.75} />)}</Scatter>
          </ScatterChart></ResponsiveContainer></div></Panel>}
        {gen !== "pareto" && gen !== "topo" && <Panel title={KINDS[gen]} hint={gen === "below_pv" ? `Overall average profit velocity: ${avg.toFixed(2)} throughput per constraint minute` : undefined} bodyClass="p-0">
          {rows.length ? <GridTable><thead><tr>{Object.keys(rows[0]).map((h) => <Th key={h} right={!["Customer", "Customer ID", "Sector"].includes(h)}>{h}</Th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{Object.entries(r).map(([h, v]) => <Td key={h} right={!["Customer", "Customer ID", "Sector"].includes(h)} className="num">{typeof v === "number" && h !== "#" ? (h.startsWith("Revenue") || h.startsWith("Total") ? money(v) : num(v, 0)) : v}</Td>)}</tr>)}</tbody></GridTable>
            : <EmptyState title="No customers match" />}
        </Panel>}
      </>}
    </div>
  );
}

type Ln = { product_id: string; quantity: string; unit_price: string };
function NewInvoice({ customers, products, periods }: { customers: { id: string; name: string; city: string | null; country: string | null }[]; products: { id: string; sku: string; name: string; price: number }[]; periods: { id: string; start_date: string; end_date: string }[] }) {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [no, setNo] = useState(""); const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [cid, setCid] = useState("");
  const [lines, setLines] = useState<Ln[]>([{ product_id: "", quantity: "", unit_price: "" }]);
  const [busy, setBusy] = useState(false);
  const prices = useQuery({ queryKey: ["historic_prices"], queryFn: async () => { const { data, error } = await supabase.from("product_prices").select("product_id,period_id,selling_price,scenario_id"); if (error) throw error; return data; } });
  const pid = periods.find((p) => date >= p.start_date && date <= p.end_date)?.id;
  const defaultPrice = (prod: string) => {
    const r = prices.data?.find((x) => x.product_id === prod && x.period_id === pid && (x.scenario_id == null || x.scenario_id === ws.scenarioId));
    return String(r?.selling_price ?? products.find((p) => p.id === prod)?.price ?? "");
  };
  const set = (i: number, patch: Partial<Ln>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const invalid = !cid ? "Choose a customer" : !/^\d{4}-\d{2}-\d{2}$/.test(date) ? "Enter a valid date" : lines.some((l) => !l.product_id || !(Number(l.quantity) > 0) || !(Number(l.unit_price) >= 0) || l.unit_price === "") ? "Each line needs a product, quantity above 0 and a unit price" : null;
  async function save() {
    setBusy(true);
    const c = customers.find((x) => x.id === cid)!;
    const { error } = await supabase.from("invoice_lines").insert(lines.map((l) => ({ company_id: ws.company.id, invoice_no: no.trim() || null, invoice_date: date, customer_id: cid, product_id: l.product_id, quantity: Number(l.quantity), unit_price: Number(l.unit_price), city: c.city, country: c.country })));
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Invoice saved with ${lines.length} line${lines.length > 1 ? "s" : ""}`); qc.invalidateQueries({ queryKey: ["invoice_lines"] }); setOpen(false);
    setLines([{ product_id: "", quantity: "", unit_price: "" }]); setNo("");
  }
  if (!ws.can("edit")) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm"><Plus className="size-4" />New invoice</Button></DialogTrigger>
      <DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle>New invoice</DialogTitle><DialogDescription>Unit prices are locked once the invoice is saved.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1"><Label htmlFor="inv-no">Invoice no.</Label><Input id="inv-no" value={no} onChange={(e) => setNo(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="inv-d">Date</Label><Input id="inv-d" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="space-y-1"><Label>Customer</Label><Select value={cid} onValueChange={setCid}><SelectTrigger aria-label="Customer"><SelectValue placeholder="Choose…" /></SelectTrigger>
            <SelectContent>{customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
        </div>
        <div className="space-y-2">{lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_6rem_7rem_2rem] items-center gap-2">
            <Select value={l.product_id} onValueChange={(v) => set(i, { product_id: v, unit_price: defaultPrice(v) })}><SelectTrigger aria-label={`Product line ${i + 1}`}><SelectValue placeholder="Product…" /></SelectTrigger>
              <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.sku} · {p.name}</SelectItem>)}</SelectContent></Select>
            <Input aria-label={`Quantity line ${i + 1}`} type="number" placeholder="Qty" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} />
            <Input aria-label={`Unit price line ${i + 1}`} type="number" placeholder="Unit price" value={l.unit_price} onChange={(e) => set(i, { unit_price: e.target.value })} />
            <Button size="icon" variant="ghost" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
          </div>))}
          <Button size="sm" variant="outline" onClick={() => setLines([...lines, { product_id: "", quantity: "", unit_price: "" }])}><Plus className="size-4" />Add line</Button>
          <p className="text-xs text-muted-foreground">Total: {money(lines.reduce((a, l) => a + (Number(l.quantity) || 0) * (Number(l.unit_price) || 0), 0))}</p>
        </div>
        {invalid && <p className="text-xs text-destructive">{invalid}</p>}
        <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={!!invalid || busy} onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
