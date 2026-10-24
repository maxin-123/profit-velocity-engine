import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { Plus, Upload, Download, Boxes, Package, Factory, Clock, Layers } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { productsQ, materialsQ, bomQ, resourcesQ, timesQ, qk } from "@/lib/data";
import { familiesQ, periodsQ, pk, periodLabelOf, setForecastValue } from "@/lib/project";
import { CalendarClock } from "lucide-react";
import { PageHeader, LoadingBlock, ErrorBanner, Panel } from "@/components/kit";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { exportCSV, parseCSV } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/products")({
  head: () => ({ meta: [{ title: "Products & Materials — AndaFlow" }, { name: "description", content: "Add products, materials, bills of materials and constraint times through guided wizards." }, { property: "og:title", content: "Products & Materials — AndaFlow" }, { property: "og:description", content: "Add products, materials, bills of materials and constraint times through guided wizards." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Products,
});

const money0 = z.number({ invalid_type_error: "Enter a number" }).min(0, "Must be 0 or more");
const productSchema = z.object({
  sku: z.string().trim().min(1, "Required").max(40), name: z.string().trim().min(1, "Required").max(120), family_id: z.string().optional(), max_potential_units: money0,
  price: money0, freight_per_unit: money0, commission_per_unit: money0, variable_labor: money0,
  resource_id: z.string().optional(), minutes_per_unit: money0,
});
const materialSchema = z.object({ code: z.string().trim().min(1, "Required").max(40), name: z.string().trim().min(1, "Required").max(120), unit: z.string().max(20), unit_cost: money0, currency: z.string().trim().length(3, "3-letter code") });
const bomSchema = z.object({ product_id: z.string().min(1, "Required"), material_id: z.string().min(1, "Required"), qty_per_unit: money0 });
const timeSchema = z.object({ product_id: z.string().min(1, "Required"), resource_id: z.string().min(1, "Required"), minutes_per_unit: money0 });
const resourceSchema = z.object({ name: z.string().trim().min(1, "Required").max(80), capacity_hours: money0, is_constraint: z.boolean() });
const datedSchema = z.object({ scenario_id: z.string().min(1, "Required"), entity_id: z.string().min(1, "Required"), from: z.string().min(1, "Required"), value: money0 });
const editProductSchema = z.object({ product_id: z.string().min(1, "Required"), name: z.string().max(120).optional(), family_id: z.string().optional(), max_potential_units: z.number().min(0, "Must be 0 or more").optional() });
const familySchema = z.object({ name: z.string().trim().min(1, "Required").max(60) });

function Action({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">{icon}{title}</div>
      <p className="flex-1 text-xs text-muted-foreground">{text}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Products() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const products = useQuery(productsQ), materials = useQuery(materialsQ), bom = useQuery(bomQ), resources = useQuery(resourcesQ), times = useQuery(timesQ);
  const families = useQuery(familiesQ), periods = useQuery(periodsQ);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importTarget, setImportTarget] = useState<"products" | "materials">("products");
  const canEdit = ws.can("edit");
  const err = [products, materials, bom, resources, times].find((x) => x.error)?.error;
  if (err) return <ErrorBanner error={err} />;
  if (!products.data || !materials.data || !bom.data || !resources.data || !times.data || !families.data || !periods.data) return <LoadingBlock />;
  const fOpts = families.data.map((f) => ({ value: f.id, label: f.name }));
  const fcOpts = periods.data.filter((p) => p.kind === "forecast").map((p) => ({ value: p.start_date, label: `From ${periodLabelOf(p)}` }));
  const sOpts = ws.scenarios.filter((x) => !x.is_locked).map((x) => ({ value: x.id, label: x.name }));
  const historicCount = periods.data.filter((p) => p.kind === "historic").length;
  const inv = (...k: (readonly unknown[])[]) => k.forEach((x) => qc.invalidateQueries({ queryKey: x }));
  const cid = ws.company.id;
  const constraint = resources.data.find((r) => r.is_constraint);
  const pOpts = products.data.map((p) => ({ value: p.id, label: `${p.sku} · ${p.name}` }));
  const mOpts = materials.data.map((m) => ({ value: m.id, label: `${m.code} · ${m.name}` }));
  const rOpts = resources.data.map((r) => ({ value: r.id, label: `${r.name}${r.is_constraint ? " (constraint)" : ""}` }));
  const ok = (e: { message: string } | null) => { if (e) throw new Error(e.message.includes("duplicate") ? "That record already exists" : e.message); };

  async function onImport(file: File) {
    const rows = parseCSV(await file.text());
    if (!rows.length) return toast.error("CSV is empty");
    const isP = importTarget === "products";
    const need = isP ? ["sku", "name", "price"] : ["code", "name", "unit_cost"];
    const missing = need.filter((k) => !(k in rows[0]));
    if (missing.length) return toast.error(`Missing columns: ${missing.join(", ")}`);
    const bad = rows.findIndex((r) => need.slice(0, 2).some((k) => !r[k]) || !Number.isFinite(Number(r[need[2]])) || Number(r[need[2]]) < 0);
    if (bad >= 0) return toast.error(`Row ${bad + 2} is invalid`);
    const payload = rows.map((r) => isP
      ? { company_id: cid, sku: r.sku, name: r.name, category: r.category || null, price: Number(r.price), freight_per_unit: Number(r.freight_per_unit || 0), commission_per_unit: Number(r.commission_per_unit || 0), variable_labor: Number(r.variable_labor || 0) }
      : { company_id: cid, code: r.code, name: r.name, unit: r.unit || "kg", unit_cost: Number(r.unit_cost), currency: r.currency || ws.company.currency });
    const { error } = isP
      ? await supabase.from("products").upsert(payload as never, { onConflict: "company_id,sku" })
      : await supabase.from("materials").upsert(payload as never, { onConflict: "company_id,code" });
    if (error) return toast.error(error.message);
    toast.success(`Imported ${rows.length} ${importTarget}`);
    inv(isP ? qk.products : qk.materials);
  }

  const btn = (label: string, primary = false) => <Button size="sm" variant={primary ? "default" : "outline"}><Plus className="size-4" />{label}</Button>;
  const importBtn = (target: "products" | "materials") => (
    <Button size="sm" variant="outline" onClick={() => { setImportTarget(target); fileRef.current?.click(); }}><Upload className="size-4" />Import CSV</Button>);

  return (
    <div>
      <PageHeader title="Products & Materials" description="Master data shared by every scenario. Add or change it with the guided forms below; view it through Reports." />
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" aria-label="CSV file" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ""; }} />
      <Panel className="mb-4">
        <div className="flex flex-wrap gap-6 p-4 text-sm">
          <span><b className="num">{products.data.length}</b> products</span><span><b className="num">{families.data.length}</b> families</span><span><b className="num">{materials.data.length}</b> materials</span>
          <span><b className="num">{bom.data.length}</b> BOM lines</span><span><b className="num">{resources.data.length}</b> resources</span>
          <span>Constraint: <b>{constraint?.name ?? "none set"}</b></span>
        </div>
      </Panel>
      {!canEdit && <p className="mb-4 text-sm text-muted-foreground">You have view-only access. Ask an admin or analyst to change master data.</p>}
      {canEdit && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Action icon={<Package className="size-4 text-primary" />} title="Products" text="Wizard: details, pricing and direct costs, then time on the constraint.">
          <FormDialog trigger={btn("Add product", true)} title="Add product" steps={["Details", "Pricing & direct costs", "Constraint time"]} schema={productSchema}
            defaults={{ sku: "", name: "", family_id: "", max_potential_units: 0, price: 0, freight_per_unit: 0, commission_per_unit: 0, variable_labor: 0, resource_id: constraint?.id ?? "", minutes_per_unit: 0 }}
            fields={[{ name: "sku", label: "Product code" }, { name: "name", label: "Name" }, { name: "family_id", label: "Product family", type: "select", options: fOpts },
              { name: "max_potential_units", label: "Maximum potential sales (units / month)", type: "number" }, { name: "price", label: "Selling price / unit (forecast starting price)", type: "number", step: 1 }, { name: "freight_per_unit", label: "Freight / unit", type: "number", step: 1, hint: "Totally variable cost" },
              { name: "commission_per_unit", label: "Commission / unit", type: "number", step: 1, hint: "Totally variable cost" }, { name: "variable_labor", label: "Variable labor / unit", type: "number", step: 1, hint: "Deducted for contribution margin, not throughput" },
              { name: "resource_id", label: "Resource", type: "select", options: rOpts, step: 2 }, { name: "minutes_per_unit", label: "Minutes per unit", type: "number", step: 2 }]}
            onSubmit={async ({ resource_id, minutes_per_unit, ...p }) => {
              const fam = families.data!.find((f) => f.id === p.family_id);
              const { data, error } = await supabase.from("products").insert({ ...p, family_id: p.family_id || null, category: fam?.name ?? null, company_id: cid }).select().single(); ok(error);
              if (data) for (const sc of ws.scenarios.filter((x) => !x.is_locked) ) await setForecastValue("price", data.id, sc.id, fcOpts[0]?.value ?? "9999", p.price, periods.data!, cid).catch(() => 0);
              if (resource_id && data) ok((await supabase.from("product_resource_times").insert({ product_id: data.id, resource_id, minutes_per_unit, company_id: cid })).error);
              inv(qk.products, qk.times);
            }} />
          <FormDialog trigger={<Button size="sm" variant="outline">Edit product</Button>} title="Edit product" schema={editProductSchema} defaults={{ product_id: "", name: "", family_id: "", max_potential_units: undefined }}
            fields={[{ name: "product_id", label: "Product", type: "select", options: pOpts }, { name: "name", label: "New name", hint: "Leave blank to keep" }, { name: "family_id", label: "Family", type: "select", options: fOpts }, { name: "max_potential_units", label: "Maximum potential sales (units / month)", type: "number", hint: "Leave blank to keep" }]}
            onSubmit={async (v) => {
              const patch: Record<string, unknown> = {};
              if (v.name?.trim()) patch.name = v.name.trim();
              if (v.family_id) { patch.family_id = v.family_id; patch.category = families.data!.find((f) => f.id === v.family_id)?.name ?? null; }
              if (v.max_potential_units != null && !Number.isNaN(v.max_potential_units)) patch.max_potential_units = v.max_potential_units;
              if (!Object.keys(patch).length) throw new Error("Nothing to change");
              ok((await supabase.from("products").update(patch as never).eq("id", v.product_id)).error); inv(qk.products);
            }} />
          <FormDialog trigger={<Button size="sm" variant="outline">Add family</Button>} title="Add product family" schema={familySchema} defaults={{ name: "" }} fields={[{ name: "name", label: "Family name" }]}
            onSubmit={async (v) => { ok((await supabase.from("product_families").insert({ name: v.name, company_id: cid })).error); inv(pk.families); }} />
          {importBtn("products")}
          <Button size="sm" variant="outline" onClick={() => exportCSV(products.data!.map(({ sku, name, category, price, freight_per_unit, commission_per_unit, variable_labor }) => ({ sku, name, category, price, freight_per_unit, commission_per_unit, variable_labor })), "products")}><Download className="size-4" />Export</Button>
        </Action>
        <Action icon={<Boxes className="size-4 text-primary" />} title="Materials" text="Add raw materials with unit cost and currency (converted through FX drivers).">
          <FormDialog trigger={btn("Add material", true)} title="Add material" schema={materialSchema} defaults={{ code: "", name: "", unit: "kg", unit_cost: 0, currency: ws.company.currency }}
            fields={[{ name: "code", label: "Code" }, { name: "name", label: "Name" }, { name: "unit", label: "Unit" }, { name: "unit_cost", label: "Unit cost", type: "number" }, { name: "currency", label: "Currency" }]}
            onSubmit={async (v) => { ok((await supabase.from("materials").insert({ ...v, company_id: cid })).error); inv(qk.materials); }} />
          {importBtn("materials")}
        </Action>
        <Action icon={<CalendarClock className="size-4 text-primary" />} title="Dated prices & costs" text={`Set a forecast selling price or material cost from a chosen month onward, per scenario. The ${historicCount} historic months are frozen and never change.`}>
          <FormDialog trigger={btn("Set price", true)} title="Set selling price" schema={datedSchema} defaults={{ scenario_id: ws.scenarioId && sOpts.some((o) => o.value === ws.scenarioId) ? ws.scenarioId : "", entity_id: "", from: fcOpts[0]?.value ?? "", value: 0 }}
            fields={[{ name: "scenario_id", label: "Scenario", type: "select", options: sOpts }, { name: "entity_id", label: "Product", type: "select", options: pOpts }, { name: "from", label: "Effective from", type: "select", options: fcOpts, hint: "Applies to this month and all later forecast months" }, { name: "value", label: "Selling price / unit", type: "number" }]}
            onSubmit={async (v) => { const n = await setForecastValue("price", v.entity_id, v.scenario_id, v.from, v.value, periods.data!, cid); toast.info(`Updated ${n} forecast months`); inv(["product_prices"]); }} />
          <FormDialog trigger={btn("Set cost")} title="Set material cost" schema={datedSchema} defaults={{ scenario_id: ws.scenarioId && sOpts.some((o) => o.value === ws.scenarioId) ? ws.scenarioId : "", entity_id: "", from: fcOpts[0]?.value ?? "", value: 0 }}
            fields={[{ name: "scenario_id", label: "Scenario", type: "select", options: sOpts }, { name: "entity_id", label: "Material", type: "select", options: mOpts }, { name: "from", label: "Effective from", type: "select", options: fcOpts, hint: "Forecast costs are independent of historic costs" }, { name: "value", label: `Unit cost (${ws.company.currency})`, type: "number" }]}
            onSubmit={async (v) => { const n = await setForecastValue("cost", v.entity_id, v.scenario_id, v.from, v.value, periods.data!, cid); toast.info(`Updated ${n} forecast months`); inv(["material_costs"]); }} />
        </Action>
        <Action icon={<Layers className="size-4 text-primary" />} title="Bill of materials" text="Link a material to a product with the quantity used per unit.">
          <FormDialog trigger={btn("Add BOM line", true)} title="Add BOM line" schema={bomSchema} defaults={{ product_id: "", material_id: "", qty_per_unit: 1 }}
            fields={[{ name: "product_id", label: "Product", type: "select", options: pOpts }, { name: "material_id", label: "Material", type: "select", options: mOpts }, { name: "qty_per_unit", label: "Quantity per unit", type: "number" }]}
            onSubmit={async (v) => { ok((await supabase.from("product_materials").upsert({ ...v, company_id: cid }, { onConflict: "product_id,material_id" })).error); inv(qk.bom); }} />
        </Action>
        <Action icon={<Clock className="size-4 text-primary" />} title="Constraint times" text="Set minutes per unit on any resource. The constraint's time drives Profit Velocity.">
          <FormDialog trigger={btn("Set time", true)} title="Set time per unit" schema={timeSchema} defaults={{ product_id: "", resource_id: constraint?.id ?? "", minutes_per_unit: 0 }}
            fields={[{ name: "product_id", label: "Product", type: "select", options: pOpts }, { name: "resource_id", label: "Resource", type: "select", options: rOpts }, { name: "minutes_per_unit", label: "Minutes per unit", type: "number" }]}
            onSubmit={async (v) => { ok((await supabase.from("product_resource_times").upsert({ ...v, company_id: cid }, { onConflict: "product_id,resource_id" })).error); inv(qk.times); }} />
        </Action>
        <Action icon={<Factory className="size-4 text-primary" />} title="Resources" text="Production resources and their capacity per period. Keep exactly one constraint.">
          <FormDialog trigger={btn("Add resource", true)} title="Add resource" schema={resourceSchema} defaults={{ name: "", capacity_hours: 400, is_constraint: false }}
            fields={[{ name: "name", label: "Resource name" }, { name: "capacity_hours", label: "Capacity hours / period", type: "number" }, { name: "is_constraint", label: "This is the constraint (bottleneck)", type: "bool" }]}
            onSubmit={async (v) => {
              if (v.is_constraint) ok((await supabase.from("resources").update({ is_constraint: false }).eq("company_id", cid)).error);
              ok((await supabase.from("resources").insert({ ...v, company_id: cid })).error); inv(qk.resources);
            }} />
        </Action>
      </div>}
      <p className="mt-4 text-xs text-muted-foreground">CSV columns — products: sku, name, category, price, freight_per_unit, commission_per_unit, variable_labor · materials: code, name, unit, unit_cost, currency. Matching SKUs/codes are updated.</p>
    </div>
  );
}
