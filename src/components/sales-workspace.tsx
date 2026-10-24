import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";
import { SalesBubble } from "@/components/sales-bubble";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { useModel } from "@/lib/data";
import { aggregateSales, type SaleLine, type TimeUnit } from "@/lib/sales";
import { PageHeader, Panel, GridTable, Th, Td, LoadingBlock, ErrorBanner, EmptyState } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { money, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { z } from "zod";
import { FormDialog } from "@/components/form-dialog";
import { FileBarChart, Plus } from "lucide-react";

const customersQ = { queryKey: ["customers"], queryFn: async () => { const { data, error } = await supabase.from("customers").select("*").order("name"); if (error) throw error; return data; } };
const invoicesQ = { queryKey: ["invoice_lines"], queryFn: async () => { const { data, error } = await supabase.from("invoice_lines").select("*").order("invoice_date", { ascending: false }).limit(5000); if (error) throw error; return data; } };

type Report = "all" | "throughput" | "constraint" | "customers" | "sales";
const REPORTS: Record<Report, string> = { all: "All sales charts", throughput: "Products — total throughput", constraint: "Products — constraint time consumed", customers: "Customers — total purchases", sales: "Sales detail report (products, customers, invoices)" };
const customerSchema = z.object({ customer_code: z.string().trim().min(1, "Required").max(30), name: z.string().trim().min(1, "Required").max(120), sector: z.string().max(60).optional(), city: z.string().max(80).optional(), country: z.string().max(80).optional() });

const COLS = ["invoice_no", "date", "customer", "city", "country", "sku", "quantity", "unit_price"];

export function SalesWorkspace({ charts = false }: { charts?: boolean }) {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draftUnit, setUnit] = useState<TimeUnit>("day");
  const [report, setReport] = useState<Report>(charts ? "all" : "sales");
  const [period, setPeriod] = useState<string>("all");
  const [generated, setGenerated] = useState<{ unit: TimeUnit; report: Report; period: string } | null>(null);
  const unit = generated?.unit ?? "day";
  const [selProduct, setSelProduct] = useState<string | null>(null);
  const [selCustomer, setSelCustomer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const customers = useQuery(customersQ);
  const invoices = useQuery(invoicesQ);
  const model = useModel(ws.scenarioId);
  const canEdit = ws.can("edit");

  const allLines: SaleLine[] = useMemo(() => (invoices.data ?? []).map((l) => ({ customerId: l.customer_id, productId: l.product_id, date: l.invoice_date, quantity: Number(l.quantity), unitPrice: Number(l.unit_price) })), [invoices.data]);
  const cutoff = useMemo(() => {
    if (!generated || generated.period === "all" || !allLines.length) return null;
    const last = Math.max(...allLines.map((l) => new Date(l.date).getTime()));
    const d = new Date(last); d.setMonth(d.getMonth() - Number(generated.period)); return d.getTime();
  }, [generated, allLines]);
  const lines = useMemo(() => (cutoff == null ? allLines : allLines.filter((l) => new Date(l.date).getTime() > cutoff)), [allLines, cutoff]);
  const tvc = useMemo(() => {
    const t: Record<string, number> = {};
    model.result?.products.forEach((p) => { t[p.id] = p.tvc; });
    model.products.forEach((p) => { if (t[p.id] == null) t[p.id] = Number(p.freight_per_unit) + Number(p.commission_per_unit); });
    return t;
  }, [model.result, model.products]);
  const prodName = (id: string) => { const p = model.products.find((x) => x.id === id); return p ? `${p.sku} · ${p.name}` : "—"; };
  const custName = (id: string) => customers.data?.find((c) => c.id === id)?.name ?? "—";
  const constraintMinutes = useMemo(() => Object.fromEntries((model.result?.products ?? []).map((p) => [p.id, p.constraintMinutes])), [model.result]);
  const materialCost = useMemo(() => Object.fromEntries((model.result?.products ?? []).map((p) => [p.id, p.materialCost])), [model.result]);
  const byProduct = useMemo(() => aggregateSales(lines, "productId", tvc, unit, constraintMinutes, materialCost).map((a) => ({ ...a, name: prodName(a.id) })), [lines, tvc, unit, constraintMinutes, materialCost, model.products]);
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
      const custRows = names.map((name) => { const f = valid.find((v) => v.cust === name); if (!f) throw new Error("Customer details missing"); return { name, city: f.city, country: f.country, company_id: ws.company.id }; });
      const { data: cs, error: ce } = await supabase.from("customers").upsert(custRows, { onConflict: "company_id,name" }).select();
      if (ce) throw ce;
      const cid = new Map(cs.map((c) => [c.name, c.id]));
      for (let i = 0; i < valid.length; i += 500) {
        const { error } = await supabase.from("invoice_lines").insert(valid.slice(i, i + 500).map((v) => ({
          company_id: ws.company.id, customer_id: cid.get(v.cust) ?? (() => { throw new Error("Customer import failed"); })(), product_id: v.pid, invoice_date: v.d.toISOString(),
          quantity: v.qty, unit_price: v.price, city: v.city, country: v.country, invoice_no: v.inv,
        })));
        if (error) throw error;
      }
      toast.success(`Imported ${valid.length} invoice lines${errs.length ? ` · skipped ${errs.length} invalid (${errs.slice(0, 5).join(", ")}${errs.length > 5 ? "…" : ""})` : ""}`);
      qc.invalidateQueries({ queryKey: ["customers"] }); qc.invalidateQueries({ queryKey: ["invoice_lines"] });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  if (customers.error || invoices.error || model.error) return <ErrorBanner error={customers.error ?? invoices.error ?? model.error} />;
  if (customers.isLoading || invoices.isLoading || model.isLoading) return <LoadingBlock />;
  const per = { hour: "hour", day: "day", month: "month" }[unit];

  const show = (r: Report) => generated?.report === r || (generated?.report === "all" && r !== "sales");
  return (
    <div className="space-y-4">
      <PageHeader title={charts ? "Charts" : "Customers & Sales"}
        actions={<>
          {canEdit && !charts && <FormDialog trigger={<Button size="sm" variant="outline"><Plus className="size-4" />Add customer</Button>} title="Add customer" schema={customerSchema} defaults={{ customer_code: "", name: "", sector: "", city: "", country: "" }}
            fields={[{ name: "customer_code", label: "Customer ID" }, { name: "name", label: "Customer name" }, { name: "sector", label: "Sector" }, { name: "city", label: "City" }, { name: "country", label: "Country" }]}
            onSubmit={async (v) => { const { error } = await supabase.from("customers").insert({ customer_code: v.customer_code, sector: v.sector || null, name: v.name, city: v.city || null, country: v.country || null, company_id: ws.company.id }); if (error) throw new Error(error.message.includes("duplicate") ? "Customer already exists" : error.message); qc.invalidateQueries({ queryKey: ["customers"] }); }} />}
          {!charts && <Button size="sm" variant="outline" onClick={downloadTemplate}><Download className="size-4" />Template</Button>}
          {canEdit && !charts && <><input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <Button size="sm" disabled={busy} onClick={() => fileRef.current?.click()}><Upload className="size-4" />{busy ? "Importing…" : "Upload invoices"}</Button></>}
        </>} />
      {!charts && <p className="text-sm text-muted-foreground">{customers.data?.length ?? 0} customers · {invoices.data?.length ?? 0} invoice lines on file. Upload invoices or add customers above; generate a report to view them.</p>}
      <Panel title="Report options">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <div className="space-y-1"><span className="text-xs text-muted-foreground">Report</span>
            <Select value={report} onValueChange={(v) => setReport(v as Report)}><SelectTrigger className="h-9 w-72" aria-label="Report"><SelectValue /></SelectTrigger>
              <SelectContent>{(charts ? (["all", "throughput", "constraint", "customers"] as Report[]) : (["sales"] as Report[])).map((k) => <SelectItem key={k} value={k}>{REPORTS[k]}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><span className="text-xs text-muted-foreground">Time unit</span>
            <Select value={draftUnit} onValueChange={(v) => setUnit(v as TimeUnit)}><SelectTrigger className="h-9 w-36" aria-label="Time unit"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="hour">Per hour</SelectItem><SelectItem value="day">Per day</SelectItem><SelectItem value="month">Per month</SelectItem></SelectContent></Select></div>
          <div className="space-y-1"><span className="text-xs text-muted-foreground">Period</span>
            <Select value={period} onValueChange={setPeriod}><SelectTrigger className="h-9 w-44" aria-label="Period"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All invoices</SelectItem><SelectItem value="3">Last 3 months</SelectItem><SelectItem value="6">Last 6 months</SelectItem><SelectItem value="12">Last 12 months</SelectItem></SelectContent></Select></div>
          <Button onClick={() => { setGenerated({ unit: draftUnit, report, period }); setSelProduct(null); setSelCustomer(null); }}><FileBarChart className="size-4" />Generate Report</Button>
        </div>
      </Panel>
      {!generated ? <EmptyState title="No report generated" description="Choose your options and click Generate Report." /> : <>

      {charts && <div className="grid gap-6 xl:grid-cols-2">
        {show("throughput") && (
        <section className="min-w-0 space-y-3" aria-label="Product throughput chart">
          <h2 className="text-sm font-semibold">Products — total throughput</h2>
          <p className="text-xs text-muted-foreground">X: units per {per} · Y: throughput per unit (selling price − direct costs) · Bubble size: total throughput</p>
          <SalesBubble data={byProduct} sizeKey="throughput" unit={unit} selected={selProduct} onPick={(id) => pick("p", id)}
            yAxis={{ key: "averageThroughputPerUnit", label: "Throughput / unit (price − direct costs)", money: true }} />
        </section>)}
        {show("constraint") && <section className="min-w-0 space-y-3" aria-label="Product constraint time chart">
          <h2 className="text-sm font-semibold">Products — constraint time consumed</h2>
          <p className="text-xs text-muted-foreground">X: T/unit = price − material cost · Y: constraint time per unit · Bubble size: constraint time per unit × units sold</p>
          <SalesBubble data={byProduct} sizeKey="constraintHours" unit={unit} selected={selProduct} onPick={(id) => pick("p", id)}
            xAxis={{ key: "averageUnitThroughputMaterial", label: "Throughput / unit (price − material)", money: true }}
            yAxis={{ key: "constraintHoursPerUnit", label: "Constraint time / unit (hr)" }} />
        </section>}
        {show("customers") && <section className="min-w-0 space-y-3 xl:col-span-2" aria-label="Customer purchases chart">
          <h2 className="text-sm font-semibold">Customers — total purchases</h2>
          <p className="text-xs text-muted-foreground">Bubble size: customer revenue</p>
          <SalesBubble data={byCustomer} sizeKey="revenue" unit={unit} selected={selCustomer} onPick={(id) => pick("c", id)} />
        </section>}
      </div>}

      {show("throughput") || show("constraint") || show("sales") ? <Panel title="Product details" bodyClass="p-0">
        <GridTable><thead><tr><Th>Product</Th><Th right>Units sold</Th><Th right>{`Units / ${per}`}</Th><Th right>Revenue</Th><Th right>Avg price</Th><Th right>TVC / unit</Th><Th right>Throughput</Th><Th right>Avg throughput / unit</Th><Th right>Avg PV ($/constraint hr)</Th><Th right>Customers</Th></tr></thead>
          <tbody>{byProduct.sort((a, b) => b.revenue - a.revenue).map((a) => { return (
            <tr key={a.id} id={`p-${a.id}`} onClick={() => setSelProduct(a.id)} className={cn("cursor-pointer", selProduct === a.id && "bg-accent")}>
              <Td className="font-medium">{a.name}</Td><Td right className="num">{num(a.units, 0)}</Td><Td right className="num">{num(a.unitsPerTime, 2)}</Td>
              <Td right className="num">{money(a.revenue)}</Td><Td right className="num">{money(a.revenue / a.units)}</Td><Td right className="num">{money(tvc[a.id] ?? 0)}</Td>
              <Td right className="num">{money(a.throughput)}</Td><Td right className="num">{a.averageThroughputPerUnit == null ? "—" : money(a.averageThroughputPerUnit)}</Td><Td right className="num">{a.profitVelocity == null ? "—" : money(a.profitVelocity)}</Td>
              <Td right className="num">{new Set(lines.filter((l) => l.productId === a.id).map((l) => l.customerId)).size}</Td>
            </tr>); })}</tbody></GridTable>
      </Panel> : null}

      {show("customers") || show("sales") ? <Panel title="Customer details" bodyClass="p-0">
        <GridTable><thead><tr><Th>Customer</Th><Th>City</Th><Th>Country</Th><Th right>Invoice lines</Th><Th right>Units</Th><Th right>Revenue</Th><Th right>{`Avg revenue / ${per}`}</Th><Th right>Throughput</Th><Th>Top product</Th></tr></thead>
          <tbody>{byCustomer.sort((a, b) => b.revenue - a.revenue).map((a) => { const c = customers.data?.find((x) => x.id === a.id);
            const top = aggregateSales(lines.filter((l) => l.customerId === a.id), "productId", tvc, unit).sort((x, y) => y.revenue - x.revenue)[0];
            return (
            <tr key={a.id} id={`c-${a.id}`} onClick={() => setSelCustomer(a.id)} className={cn("cursor-pointer", selCustomer === a.id && "bg-accent")}>
              <Td className="font-medium">{a.name}</Td><Td>{c?.city ?? "—"}</Td><Td>{c?.country ?? "—"}</Td><Td right className="num">{a.orders}</Td>
              <Td right className="num">{num(a.units, 0)}</Td><Td right className="num">{money(a.revenue)}</Td><Td right className="num">{money(a.revenuePerTime)}</Td>
              <Td right className="num">{money(a.throughput)}</Td><Td>{top ? prodName(top.id) : "—"}</Td>
            </tr>); })}</tbody></GridTable>
      </Panel> : null}

      {!charts && <Panel title={`Invoices (${invoices.data?.length ?? 0} lines)`} bodyClass="p-0 max-h-[480px] overflow-auto">
        {!invoices.data?.length ? <EmptyState title="No invoices" description="Download the template, fill it in, and upload it." /> :
        <GridTable><thead><tr><Th>Invoice</Th><Th>Date</Th><Th>Customer</Th><Th>Destination</Th><Th>Product</Th><Th right>Qty</Th><Th right>Selling price</Th><Th right>Amount</Th></tr></thead>
          <tbody>{invoices.data.filter((l) => (cutoff == null || new Date(l.invoice_date).getTime() > cutoff) && (!selCustomer || l.customer_id === selCustomer) && (!selProduct || l.product_id === selProduct)).map((l) => (
            <tr key={l.id}><Td>{l.invoice_no ?? "—"}</Td><Td>{new Date(l.invoice_date).toLocaleDateString()}</Td><Td>{custName(l.customer_id)}</Td>
              <Td>{[l.city, l.country].filter(Boolean).join(", ") || "—"}</Td><Td>{prodName(l.product_id)}</Td>
              <Td right className="num">{num(Number(l.quantity), 0)}</Td><Td right className="num">{money(Number(l.unit_price))}</Td><Td right className="num">{money(Number(l.quantity) * Number(l.unit_price))}</Td></tr>))}</tbody></GridTable>}
      </Panel>}
      {(selProduct || selCustomer) && <Button variant="outline" size="sm" onClick={() => { setSelProduct(null); setSelCustomer(null); }}>Clear selection</Button>}
      </>}
    </div>
  );
}
