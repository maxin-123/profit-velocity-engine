import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { computeScenario, type EngineDrivers, type EngineInput, type EngineProduct, type PreviewAdjust } from "@/lib/engine";
import type { Database } from "@/integrations/supabase/types";

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Scenario = Tables<"scenarios">;
export type Driver = Tables<"drivers">;

async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

export const qk = {
  products: ["products"] as const,
  materials: ["materials"] as const,
  bom: ["bom"] as const,
  resources: ["resources"] as const,
  times: ["times"] as const,
  scenarios: ["scenarios"] as const,
  drivers: (id: string) => ["drivers", id] as const,
};

export const productsQ = queryOptions({ queryKey: qk.products, queryFn: () => q(supabase.from("products").select("*").order("sku")) });
export const materialsQ = queryOptions({ queryKey: qk.materials, queryFn: () => q(supabase.from("materials").select("*").order("code")) });
export const bomQ = queryOptions({ queryKey: qk.bom, queryFn: () => q(supabase.from("product_materials").select("*")) });
export const resourcesQ = queryOptions({ queryKey: qk.resources, queryFn: () => q(supabase.from("resources").select("*").order("name")) });
export const timesQ = queryOptions({ queryKey: qk.times, queryFn: () => q(supabase.from("product_resource_times").select("*")) });
export const scenariosQ = queryOptions({ queryKey: qk.scenarios, queryFn: () => q(supabase.from("scenarios").select("*").order("created_at")) });
export const driversQ = (scenarioId: string) =>
  queryOptions({
    queryKey: qk.drivers(scenarioId),
    enabled: !!scenarioId,
    queryFn: () => q(supabase.from("drivers").select("*").eq("scenario_id", scenarioId)),
  });

export function driversToEngine(rows: Driver[]): EngineDrivers {
  const d: EngineDrivers = { pricePct: {}, materialPct: {}, inflationPct: {}, fx: {}, mix: {}, totalVolume: Array(12).fill(0), overhead: Array(12).fill(0) };
  for (const r of rows) {
    const v = Number(r.value);
    switch (r.category) {
      case "price": if (r.entity_id) d.pricePct[r.entity_id] = v; break;
      case "material_cost": if (r.entity_id) d.materialPct[r.entity_id] = v; break;
      case "inflation": if (r.entity_id) d.inflationPct[r.entity_id] = v; break;
      case "mix": if (r.entity_id) d.mix[r.entity_id] = v; break;
      case "fx": d.fx[r.key] = v; break;
      case "volume": if (r.period) d.totalVolume[r.period - 1] = v; break;
      case "overhead": if (r.period) d.overhead[r.period - 1] = v; break;
      case "working_capital": d.wc = { dso: 45, dio: 30, dpo: 35, ...d.wc }; if (r.key === "dso" || r.key === "dio" || r.key === "dpo") d.wc[r.key] = v; break;
    }
  }
  return d;
}

/** Loads master data + one scenario's drivers and runs the engine. */
export function useModel(scenarioId: string | undefined, adjust?: PreviewAdjust) {
  const products = useQuery(productsQ);
  const materials = useQuery(materialsQ);
  const bom = useQuery(bomQ);
  const resources = useQuery(resourcesQ);
  const times = useQuery(timesQ);
  const drivers = useQuery(driversQ(scenarioId ?? ""));
  const all = [products, materials, bom, resources, times, drivers];
  const isLoading = all.some((x) => x.isLoading) || !scenarioId;
  const error = all.find((x) => x.error)?.error as Error | undefined;
  let input: EngineInput | null = null;
  if (!isLoading && !error && products.data && materials.data && bom.data && resources.data && times.data && drivers.data) {
    input = buildInput(products.data, materials.data, bom.data, resources.data, times.data, drivers.data);
  }
  const result = input ? computeScenario({ ...input, adjust }) : null;
  const constraint = resources.data?.find((r) => r.is_constraint) ?? null;
  return { isLoading, error, input, result, constraint, drivers: drivers.data ?? [], products: products.data ?? [], materials: materials.data ?? [] };
}

export function buildInput(
  products: Tables<"products">[], materials: Tables<"materials">[], bom: Tables<"product_materials">[],
  resources: Tables<"resources">[], times: Tables<"product_resource_times">[], drivers: Driver[],
): EngineInput {
  const constraint = resources.find((r) => r.is_constraint);
  const eProducts: EngineProduct[] = products.filter((p) => p.active).map((p) => ({
    id: p.id, sku: p.sku, name: p.name, price: Number(p.price), freight: Number(p.freight_per_unit),
    commission: Number(p.commission_per_unit), variableLabor: Number(p.variable_labor),
    constraintMinutes: Number(times.find((t) => t.product_id === p.id && t.resource_id === constraint?.id)?.minutes_per_unit ?? 0),
    bom: bom.filter((b) => b.product_id === p.id).map((b) => ({ materialId: b.material_id, qty: Number(b.qty_per_unit) })),
  }));
  return {
    products: eProducts,
    materials: materials.map((m) => ({ id: m.id, code: m.code, name: m.name, unitCost: Number(m.unit_cost), currency: m.currency })),
    drivers: driversToEngine(drivers),
    constraintCapacityHours: Number(constraint?.capacity_hours ?? 0),
  };
}

/** Loads a model for several scenarios (compare / reports). */
export async function loadModels(ids: string[]) {
  const [p, m, b, r, t, d] = await Promise.all([
    q(supabase.from("products").select("*")), q(supabase.from("materials").select("*")),
    q(supabase.from("product_materials").select("*")), q(supabase.from("resources").select("*")),
    q(supabase.from("product_resource_times").select("*")),
    q(supabase.from("drivers").select("*").in("scenario_id", ids)),
  ]);
  return Object.fromEntries(ids.map((id) => [id, computeScenario(buildInput(p, m, b, r, t, d.filter((x) => x.scenario_id === id)))]));
}

/** Persists computed results so every module reads the same numbers. */
export async function persistResults(scenarioId: string, companyId: string, result: ReturnType<typeof computeScenario>) {
  const { buildStatements } = await import("@/lib/engine");
  const vr = result.products.map((p) => ({
    company_id: companyId, scenario_id: scenarioId, product_id: p.id, throughput: p.throughput,
    contribution_margin: p.cm, profit_velocity: p.pv, score: p.score, computed_at: new Date().toISOString(),
  }));
  const s = buildStatements(result);
  const fl = (["pnl", "cashflow", "balance"] as const).flatMap((st) =>
    s[st].flatMap((l) => l.values.map((v, i) => ({
      company_id: companyId, scenario_id: scenarioId, statement: st, line_item: l.key, period: i + 1, amount: v, computed_at: new Date().toISOString(),
    }))));
  await supabase.from("velocity_results").upsert(vr, { onConflict: "scenario_id,product_id" });
  await supabase.from("financial_lines").upsert(fl, { onConflict: "scenario_id,statement,line_item,period" });
}

export async function duplicateScenario(src: Scenario, name: string, userId: string, versionType?: Scenario["version_type"]) {
  const { data: s, error } = await supabase.from("scenarios").insert({
    name, version_type: versionType ?? src.version_type, base_scenario_id: src.id, description: src.description,
    status: "draft", created_by: userId, company_id: src.company_id,
  }).select().single();
  if (error || !s) throw new Error(error?.message ?? "Failed");
  const drivers = await q(supabase.from("drivers").select("*").eq("scenario_id", src.id));
  const rows = drivers.map(({ id: _id, created_at: _c, updated_at: _u, ...rest }) => ({ ...rest, scenario_id: s.id }));
  if (rows.length) {
    const { error: e2 } = await supabase.from("drivers").insert(rows);
    if (e2) throw new Error(e2.message);
  }
  return s;
}

export async function resetToBase(target: Scenario) {
  if (!target.base_scenario_id) throw new Error("This scenario has no base case");
  const base = await q(supabase.from("drivers").select("*").eq("scenario_id", target.base_scenario_id));
  const current = await q(supabase.from("drivers").select("*").eq("scenario_id", target.id));
  for (const c of current) {
    const b = base.find((x) => x.category === c.category && x.key === c.key && x.entity_id === c.entity_id && x.period === c.period);
    if (b && Number(b.value) !== Number(c.value)) {
      const { error } = await supabase.from("drivers").update({ value: b.value }).eq("id", c.id);
      if (error) throw new Error(error.message);
    }
  }
}
