import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Cell } from "recharts";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { useModel } from "@/lib/data";
import { aggregateSales, type Agg, type SaleLine, type TimeUnit } from "@/lib/sales";
import { PageHeader, Panel, GridTable, Th, Td, LoadingBlock, ErrorBanner, EmptyState } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { money, num } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/customers")({
  head: () => ({ meta: [{ title: "Customers & Sales — AndaFlow" }, { name: "description", content: "Upload invoices and see throughput and profit velocity by product and customer." }, { property: "og:title", content: "Customers & Sales — AndaFlow" }, { property: "og:description", content: "Explore invoice throughput, units per time and profit velocity by product and customer." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Customers,
});

const customersQ = { queryKey: ["customers"], queryFn: async () => { const { data, error } = await supabase.from("customers").select("*").order("name"); if (error) throw error; return data; } };
const invoicesQ = { queryKey: ["invoice_lines"], queryFn: async () => { const { data, error } = await supabase.from("invoice_lines").select("*").order("invoice_date", { ascending: false }).limit(5000); if (error) throw error; return data; } };

const COLS = ["invoice_no", "date", "customer", "city", "country", "sku", "quantity", "unit_price"];

function Bubble({ data, xKey, xLabel, onPick, selected }: { data: (Agg & { name: string })[]; xKey: "unitsPerTime" | "revenuePerTime"; xLabel: string; onPick: (id: string) => void; selected: string | null }) {
  if (!data.length) return <EmptyState title="No invoice data yet" description="Upload invoices to see this chart." />;
  return (
    <div className="h-80">
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 10, right: 20, bottom: 30, left: 20 }}>
          <CartesianGrid stroke="var(--border)" />
          <XAxis type="number" dataKey={xKey} name={xLabel} tickFormatter={(v) => xKey === "revenuePerTime" ? money(v, true) : num(v, 1)} label={{ value: xLabel, position: "insideBottom", offset: -18, fontSize: 12 }} fontSize={11} />
          <YAxis type="number" dataKey="throughput" name="Throughput" tickFormatter={(v) => money(v, true)} fontSize={11} label={{ value: "Throughput", angle: -90, position: "insideLeft", fontSize: 12 }} />
          <ZAxis type="number" dataKey="revenue" range={[80, 1600]} name="Revenue" />
          <Tooltip cursor={{ strokeDasharray: "3 3" }} content={({ payload }) => {
            const p = payload?.[0]?.payload as (Agg & { name: string }) | undefined;
            return p ? <div className="rounded-md border bg-popover p-2 text-xs shadow"><b>{p.name}</b><div>Revenue {money(p.revenue)}</div><div>Total throughput: {money(p.throughput)}</div><div>Average throughput / unit: {p.averageThroughputPerUnit == null ? "Unavailable" : money(p.averageThroughputPerUnit)}</div><div>Average profit velocity: {p.profitVelocity == null ? "Unavailable" : `${money(p.profitVelocity)} / constraint hr`}</div><div className="text-muted-foreground">Invoice selling prices · scenario costs</div><div>{xLabel}: {xKey === "revenuePerTime" ? money(p[xKey]) : num(p[xKey], 2)}</div></div> : null;
          }} />
          <Scatter data={data} onClick={(d) => onPick((d as unknown as { payload: Agg }).payload?.id ?? (d as unknown as Agg).id)} className="cursor-pointer">
            {data.map((d) => <Cell key={d.id} fill="var(--primary)" fillOpacity={selected === d.id ? 0.95 : 0.45} stroke="var(--primary)" strokeWidth={selected === d.id ? 3 : 1} />)}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

function Customers() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [unit, setUnit] = useState<TimeUnit>("day");
  const [selProduct, setSelProduct] = useState<string | null>(null);
  const [selCustomer, setSelCustomer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const customers = useQuery(customersQ);
  const invoices = useQuery(invoicesQ);
  const model = useModel(ws.scenarioId);
  const canEdit = ws.can("edit");

  const lines: SaleLine[] = useMemo(() => (invoices.data ?? []).map((l) => ({ customerId: l.customer_id, productId: l.product_id, date: l.invoice_date, quantity: Number(l.quantity), unitPrice: Number(l.unit_price) })), [invoices.data]);
  const tvc = useMemo(() => {
    const t: Record<string, number> = {};
    model.result?.products.forEach((p) => { t[p.id] = p.tvc; });
    model.products.forEach((p) => { if (t[p.id] == null) t[p.id] = Number(p.freight_per_unit) + Number(p.commission_per_unit); });
    return t;
  }, [model.result, model.products]);
  const prodName = (id: string) => { const p = model.products.find((x) => x.id === id); return p ? `${p.sku} · ${p.name}` : "—"; };
  const custName = (id: string) => customers.data?.find((c) => c.id === id)?.name ?? "—";
  const constraintMinutes = useMemo(() => Object.fromEntries((model.result?.products ?? []).map((p) => [p.id, p.constraintMinutes])), [model.result]);
  const byProduct = useMemo(() => aggregateSales(lines, "productId", tvc, unit, constraintMinutes).map((a) => ({ ...a, name: prodName(a.id) })), [lines, tvc, unit, constraintMinutes, model.products]);
  const byCustomer = useMemo(() => aggregateSales(lines, "customerId", tvc, unit, constraintMinutes).map((a) => ({ ...a, name: custName(a.id) })), [lines, tvc, unit, constraintMinutes, customers.data]);

  function pick(kind: "p" | "c", id: string) {
    if (kind === "p") setSelProduct(id); else setSelCustomer(id);
    setTimeout(() => document.getElementById(`${kind}-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const ws1 = XLSX.utils.aoa_to_sheet([COLS, ["INV-2001", "2026-09-15", "Acme Ltd", "Riyadh", "Saudi Arabia", model.products[0]?.sku ?? "SKU-1", 25, 120]]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws1, "Invoices"); XLSX.writeFile(wb, "invoice-template.xlsx");
  }

  async function upload(file: File) {
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
      const norm = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase().replace(/\s+/g, "_"), v])));
      const bySku = new Map(model.products.map((p) => [p.sku.toLowerCase(), p.id]));
      const errs: string[] = [];
      const valid = norm.map((r, i) => {
        const sku = String(r.sku ?? r.product ?? "").trim().toLowerCase();
        const pid = bySku.get(sku);
        const d = r.date instanceof Date ? r.date : new Date(String(r.date));
        const qty = Number(r.quantity), price = Number(r.unit_price ?? r.price);
        const cust = String(r.customer ?? "").trim();
        if (!cust || !pid || isNaN(d.getTime()) || !(qty > 0) || !(price >= 0)) { errs.push(`Row ${i + 2}`); return null; }
        return { cust, pid, d, qty, price, city: String(r.city ?? "").trim() || null, country: String(r.country ?? "").trim() || null, inv: String(r.invoice_no ?? "").trim() || null };
      }).filter((x): x is NonNullable<typeof x> => !!x);
      if (!valid.length) throw new Error("No valid rows. Check the columns match the template and SKUs exist.");
      const names = [...new Set(valid.map((v) => v.cust))];
      const custRows = names.map((name) => { const f = valid.find((v) => v.cust === name)!; return { name, city: f.city, country: f.country, company_id: ws.company.id }; });
      const { data: cs, error: ce } = await supabase.from("customers").upsert(custRows, { onConflict: "company_id,name" }).select();
      if (ce) throw ce;
      const cid = new Map(cs.map((c) => [c.name, c.id]));
      for (let i = 0; i < valid.length; i += 500) {
        const { error } = await supabase.from("invoice_lines").insert(valid.slice(i, i + 500).map((v) => ({
          company_id: ws.company.id, customer_id: cid.get(v.cust)!, product_id: v.pid, invoice_date: v.d.toISOString(),
          quantity: v.qty, unit_price: v.price, city: v.city, country: v.country, invoice_no: v.inv,
        })));
        if (error) throw error;
      }
      toast.success(`Imported ${valid.length} invoice lines${errs.length ? ` · skipped ${errs.length} invalid (${errs.slice(0, 5).join(", ")}${errs.length > 5 ? "…" : ""})` : ""}`);
      qc.invalidateQueries({ queryKey: ["customers"] }); qc.invalidateQueries({ queryKey: ["invoice_lines"] });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  if (customers.error || invoices.error) return <ErrorBanner error={customers.error ?? invoices.error} />;
  if (customers.isLoading || invoices.isLoading || model.isLoading) return <LoadingBlock />;
  const per = { hour: "hour", day: "day", month: "month" }[unit];

  return (
    <div className="space-y-4">
      <PageHeader title="Customers & Sales" description="Upload invoices to see who buys what, where it ships, and how much throughput each product and customer generates."
        actions={<>
          <Select value={unit} onValueChange={(v) => setUnit(v as TimeUnit)}>
            <SelectTrigger className="h-9 w-36" aria-label="Time unit"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="hour">Per hour</SelectItem><SelectItem value="day">Per day</SelectItem><SelectItem value="month">Per month</SelectItem></SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={downloadTemplate}><Download className="size-4" />Template</Button>
          {canEdit && <><input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <Button size="sm" disabled={busy} onClick={() => fileRef.current?.click()}><Upload className="size-4" />{busy ? "Importing…" : "Upload invoices"}</Button></>}
        </>} />

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={`Products — throughput vs units per ${per}`} hint="Bubble size = revenue. Click a bubble to see the product's details below.">
          <Bubble data={byProduct} xKey="unitsPerTime" xLabel={`Units per ${per}`} selected={selProduct} onPick={(id) => pick("p", id)} />
        </Panel>
        <Panel title={`Customers — throughput vs units per ${per}`} hint="Bubble size = customer's total purchases. Click a bubble to see the customer below.">
          <Bubble data={byCustomer} xKey="unitsPerTime" xLabel={`Units per ${per}`} selected={selCustomer} onPick={(id) => pick("c", id)} />
        </Panel>
      </div>

      <Panel title="Product details" bodyClass="p-0">
        <GridTable><thead><tr><Th>Product</Th><Th right>Units sold</Th><Th right>{`Units / ${per}`}</Th><Th right>Revenue</Th><Th right>Avg price</Th><Th right>TVC / unit</Th><Th right>Throughput</Th><Th right>Avg throughput / unit</Th><Th right>Avg PV ($/constraint hr)</Th><Th right>Customers</Th></tr></thead>
          <tbody>{byProduct.sort((a, b) => b.revenue - a.revenue).map((a) => { return (
            <tr key={a.id} id={`p-${a.id}`} onClick={() => setSelProduct(a.id)} className={cn("cursor-pointer", selProduct === a.id && "bg-accent")}>
              <Td className="font-medium">{a.name}</Td><Td right className="num">{num(a.units, 0)}</Td><Td right className="num">{num(a.unitsPerTime, 2)}</Td>
              <Td right className="num">{money(a.revenue)}</Td><Td right className="num">{money(a.revenue / a.units)}</Td><Td right className="num">{money(tvc[a.id] ?? 0)}</Td>
              <Td right className="num">{money(a.throughput)}</Td><Td right className="num">{a.averageThroughputPerUnit == null ? "—" : money(a.averageThroughputPerUnit)}</Td><Td right className="num">{a.profitVelocity == null ? "—" : money(a.profitVelocity)}</Td>
              <Td right className="num">{new Set(lines.filter((l) => l.productId === a.id).map((l) => l.customerId)).size}</Td>
            </tr>); })}</tbody></GridTable>
      </Panel>

      <Panel title="Customer details" bodyClass="p-0">
        <GridTable><thead><tr><Th>Customer</Th><Th>City</Th><Th>Country</Th><Th right>Invoice lines</Th><Th right>Units</Th><Th right>Revenue</Th><Th right>{`Avg revenue / ${per}`}</Th><Th right>Throughput</Th><Th>Top product</Th></tr></thead>
          <tbody>{byCustomer.sort((a, b) => b.revenue - a.revenue).map((a) => { const c = customers.data?.find((x) => x.id === a.id);
            const top = aggregateSales(lines.filter((l) => l.customerId === a.id), "productId", tvc, unit).sort((x, y) => y.revenue - x.revenue)[0];
            return (
            <tr key={a.id} id={`c-${a.id}`} onClick={() => setSelCustomer(a.id)} className={cn("cursor-pointer", selCustomer === a.id && "bg-accent")}>
              <Td className="font-medium">{a.name}</Td><Td>{c?.city ?? "—"}</Td><Td>{c?.country ?? "—"}</Td><Td right className="num">{a.orders}</Td>
              <Td right className="num">{num(a.units, 0)}</Td><Td right className="num">{money(a.revenue)}</Td><Td right className="num">{money(a.revenuePerTime)}</Td>
              <Td right className="num">{money(a.throughput)}</Td><Td>{top ? prodName(top.id) : "—"}</Td>
            </tr>); })}</tbody></GridTable>
      </Panel>

      <Panel title={`Invoices (${invoices.data?.length ?? 0} lines)`} bodyClass="p-0 max-h-[480px] overflow-auto">
        {!invoices.data?.length ? <EmptyState title="No invoices" description="Download the template, fill it in, and upload it." /> :
        <GridTable><thead><tr><Th>Invoice</Th><Th>Date</Th><Th>Customer</Th><Th>Destination</Th><Th>Product</Th><Th right>Qty</Th><Th right>Selling price</Th><Th right>Amount</Th></tr></thead>
          <tbody>{invoices.data.filter((l) => (!selCustomer || l.customer_id === selCustomer) && (!selProduct || l.product_id === selProduct)).map((l) => (
            <tr key={l.id}><Td>{l.invoice_no ?? "—"}</Td><Td>{new Date(l.invoice_date).toLocaleDateString()}</Td><Td>{custName(l.customer_id)}</Td>
              <Td>{[l.city, l.country].filter(Boolean).join(", ") || "—"}</Td><Td>{prodName(l.product_id)}</Td>
              <Td right className="num">{num(Number(l.quantity), 0)}</Td><Td right className="num">{money(Number(l.unit_price))}</Td><Td right className="num">{money(Number(l.quantity) * Number(l.unit_price))}</Td></tr>))}</tbody></GridTable>}
      </Panel>
      {(selProduct || selCustomer) && <Button variant="outline" size="sm" onClick={() => { setSelProduct(null); setSelCustomer(null); }}>Clear selection</Button>}
    </div>
  );
}
