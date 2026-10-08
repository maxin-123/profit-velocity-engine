import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Upload, Download } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { productsQ, materialsQ, bomQ, resourcesQ, timesQ, qk } from "@/lib/data";
import { PageHeader, LoadingBlock, ErrorBanner, Panel } from "@/components/kit";
import { EntityGrid, type Col } from "@/components/entity-grid";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exportCSV, parseCSV } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/products")({
  head: () => ({ meta: [{ title: "Products & Materials — AndaFlow" }, { name: "description", content: "Manage products, materials, bills of materials and constraint times." }, { property: "og:title", content: "Products & Materials — AndaFlow" }, { property: "og:description", content: "Manage products, materials, bills of materials and constraint times." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Products,
});

const P_COLS: Col[] = [
  { key: "sku", label: "SKU", required: true, width: "w-24" }, { key: "name", label: "Name", required: true, width: "w-48" }, { key: "category", label: "Category", width: "w-32" },
  { key: "price", label: "Price", type: "number", min: 0 }, { key: "freight_per_unit", label: "Freight/u", type: "number", min: 0, hint: "Part of totally variable cost" },
  { key: "commission_per_unit", label: "Commission/u", type: "number", min: 0, hint: "Part of totally variable cost" },
  { key: "variable_labor", label: "Var. labor/u", type: "number", min: 0, hint: "Other variable cost — deducted for CM, not T" }, { key: "active", label: "Active", type: "bool" },
];
const M_COLS: Col[] = [
  { key: "code", label: "Code", required: true, width: "w-24" }, { key: "name", label: "Name", required: true, width: "w-48" }, { key: "unit", label: "Unit", width: "w-20" },
  { key: "unit_cost", label: "Unit cost", type: "number", min: 0 }, { key: "currency", label: "Currency", width: "w-20", hint: "Converted using FX drivers" },
];

function Products() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const products = useQuery(productsQ), materials = useQuery(materialsQ), bom = useQuery(bomQ), resources = useQuery(resourcesQ), times = useQuery(timesQ);
  const [bomProduct, setBomProduct] = useState("");
  const [addMat, setAddMat] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [importTarget, setImportTarget] = useState<"products" | "materials">("products");
  const canEdit = ws.can("edit"), canDelete = ws.can("delete");
  const err = [products, materials, bom, resources, times].find((x) => x.error)?.error;
  if (err) return <ErrorBanner error={err} />;
  if (!products.data || !materials.data || !bom.data || !resources.data || !times.data) return <LoadingBlock />;
  const inv = (...k: (readonly unknown[])[]) => k.forEach((x) => qc.invalidateQueries({ queryKey: x }));
  const selProduct = bomProduct || products.data[0]?.id || "";

  async function addProduct() {
    const n = products.data!.length + 1;
    const { error } = await supabase.from("products").insert({ sku: `NEW-${n}-${Date.now() % 1000}`, name: "New product", company_id: ws.company.id });
    if (error) return toast.error(error.message);
    inv(qk.products);
  }
  async function addMaterial() {
    const { error } = await supabase.from("materials").insert({ code: `MAT-${Date.now() % 10000}`, name: "New material", company_id: ws.company.id });
    if (error) return toast.error(error.message);
    inv(qk.materials);
  }
  async function addResource() {
    const { error } = await supabase.from("resources").insert({ name: "New resource", capacity_hours: 400, company_id: ws.company.id });
    if (error) return toast.error(error.message);
    inv(qk.resources);
  }
  async function addBomLine() {
    if (!addMat) return toast.error("Pick a material");
    const { error } = await supabase.from("product_materials").insert({ product_id: selProduct, material_id: addMat, qty_per_unit: 1, company_id: ws.company.id });
    if (error) return toast.error(error.message.includes("duplicate") ? "Material already in BOM" : error.message);
    setAddMat(""); inv(qk.bom);
  }
  async function ensureTimes() {
    const rows = products.data!.flatMap((p) => resources.data!.filter((r) => !times.data!.some((t) => t.product_id === p.id && t.resource_id === r.id))
      .map((r) => ({ product_id: p.id, resource_id: r.id, minutes_per_unit: 0, company_id: ws.company.id })));
    if (!rows.length) return toast.info("All products already have times for every resource");
    const { error } = await supabase.from("product_resource_times").insert(rows);
    if (error) return toast.error(error.message);
    inv(qk.times);
  }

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
      ? { company_id: ws.company.id, sku: r.sku, name: r.name, category: r.category || null, price: Number(r.price), freight_per_unit: Number(r.freight_per_unit || 0), commission_per_unit: Number(r.commission_per_unit || 0), variable_labor: Number(r.variable_labor || 0) }
      : { company_id: ws.company.id, code: r.code, name: r.name, unit: r.unit || "kg", unit_cost: Number(r.unit_cost), currency: r.currency || ws.company.currency });
    const { error } = isP
      ? await supabase.from("products").upsert(payload as never, { onConflict: "company_id,sku" })
      : await supabase.from("materials").upsert(payload as never, { onConflict: "company_id,code" });
    if (error) return toast.error(error.message);
    toast.success(`Imported ${rows.length} ${importTarget}`);
    inv(isP ? qk.products : qk.materials);
  }

  const importBtn = (target: "products" | "materials") => canEdit && (
    <Button size="sm" variant="outline" onClick={() => { setImportTarget(target); fileRef.current?.click(); }}><Upload className="size-4" />Import CSV</Button>);

  const constraint = resources.data.find((r) => r.is_constraint);
  return (
    <div>
      <PageHeader title="Products & Materials" description="Master data shared by every scenario." />
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" aria-label="CSV file" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ""; }} />
      <Tabs defaultValue="products">
        <TabsList className="h-auto flex-wrap"><TabsTrigger value="products">Products</TabsTrigger><TabsTrigger value="materials">Materials</TabsTrigger><TabsTrigger value="bom">Bill of materials</TabsTrigger><TabsTrigger value="resources">Resources & constraint times</TabsTrigger></TabsList>
        <TabsContent value="products" className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">{canEdit && <Button size="sm" onClick={addProduct}><Plus className="size-4" />Add product</Button>}{importBtn("products")}
            <Button size="sm" variant="outline" onClick={() => exportCSV(products.data!.map(({ sku, name, category, price, freight_per_unit, commission_per_unit, variable_labor }) => ({ sku, name, category, price, freight_per_unit, commission_per_unit, variable_labor })), "products")}><Download className="size-4" />Export</Button></div>
          <EntityGrid table="products" rows={products.data} cols={P_COLS} canEdit={canEdit} canDelete={canDelete} deleteLabel={(r) => String(r.name)} invalidate={[[...qk.products]]} />
          <p className="text-xs text-muted-foreground">CSV columns: sku, name, category, price, freight_per_unit, commission_per_unit, variable_labor. Matching SKUs are updated.</p>
        </TabsContent>
        <TabsContent value="materials" className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">{canEdit && <Button size="sm" onClick={addMaterial}><Plus className="size-4" />Add material</Button>}{importBtn("materials")}</div>
          <EntityGrid table="materials" rows={materials.data} cols={M_COLS} canEdit={canEdit} canDelete={canDelete} deleteLabel={(r) => String(r.name)} invalidate={[[...qk.materials]]} />
          <p className="text-xs text-muted-foreground">CSV columns: code, name, unit, unit_cost, currency.</p>
        </TabsContent>
        <TabsContent value="bom" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selProduct} onValueChange={setBomProduct}><SelectTrigger className="w-64" aria-label="Product"><SelectValue /></SelectTrigger>
              <SelectContent>{products.data.map((p) => <SelectItem key={p.id} value={p.id}>{p.sku} · {p.name}</SelectItem>)}</SelectContent></Select>
            {canEdit && <>
              <Select value={addMat} onValueChange={setAddMat}><SelectTrigger className="w-56" aria-label="Material to add"><SelectValue placeholder="Add material…" /></SelectTrigger>
                <SelectContent>{materials.data.map((m) => <SelectItem key={m.id} value={m.id}>{m.code} · {m.name}</SelectItem>)}</SelectContent></Select>
              <Button size="sm" onClick={addBomLine}><Plus className="size-4" />Add line</Button></>}
          </div>
          <EntityGrid table="product_materials" canEdit={canEdit} canDelete={canEdit} invalidate={[[...qk.bom]]}
            rows={bom.data.filter((b) => b.product_id === selProduct).map((b) => ({ ...b, material: materials.data!.find((m) => m.id === b.material_id)?.name }))}
            cols={[{ key: "material_id", label: "Material", type: "select", options: materials.data.map((m) => ({ value: m.id, label: `${m.code} · ${m.name}` })) }, { key: "qty_per_unit", label: "Qty per unit", type: "number", min: 0 }]}
            deleteLabel={(r) => `BOM line ${String(r.material)}`} />
        </TabsContent>
        <TabsContent value="resources" className="mt-4 space-y-4">
          <div className="flex gap-2">{canEdit && <><Button size="sm" onClick={addResource}><Plus className="size-4" />Add resource</Button><Button size="sm" variant="outline" onClick={ensureTimes}>Fill missing times</Button></>}</div>
          <EntityGrid table="resources" rows={resources.data} canEdit={canEdit} canDelete={canDelete} invalidate={[[...qk.resources]]} deleteLabel={(r) => String(r.name)}
            cols={[{ key: "name", label: "Resource", required: true, width: "w-48" }, { key: "is_constraint", label: "Constraint", type: "bool", hint: "The bottleneck used for Profit Velocity. Keep exactly one." }, { key: "capacity_hours", label: "Capacity hrs/period", type: "number", min: 0 }]} />
          <Panel title="Minutes per unit" hint={`Constraint time drives PV. Current constraint: ${constraint?.name ?? "none"}`} bodyClass="p-0">
            <EntityGrid table="product_resource_times" canEdit={canEdit} canDelete={false} invalidate={[[...qk.times]]}
              rows={times.data.map((t) => ({ ...t, product: products.data!.find((p) => p.id === t.product_id)?.sku ?? "", resource: resources.data!.find((r) => r.id === t.resource_id)?.name ?? "" }))
                .sort((a, b) => a.product.localeCompare(b.product) || a.resource.localeCompare(b.resource))}
              cols={[{ key: "product", label: "Product" }, { key: "resource", label: "Resource" }, { key: "minutes_per_unit", label: "Minutes / unit", type: "number", min: 0 }].map((c) => c.key === "minutes_per_unit" ? c as Col : { ...c, type: undefined } as Col)} />
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  );
}
