import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

export const pk = {
  settings: ["project_settings"] as const, periods: ["periods"] as const, families: ["product_families"] as const,
  groups: ["machine_groups"] as const, machines: ["machines"] as const, routings: ["routings"] as const, runs: ["production_runs"] as const,
};
export const settingsQ = queryOptions({ queryKey: pk.settings, queryFn: async () => (await q(supabase.from("project_settings").select("*").limit(1)))[0] ?? null });
export const periodsQ = queryOptions({ queryKey: pk.periods, queryFn: () => q(supabase.from("periods").select("*").order("start_date")) });
export const familiesQ = queryOptions({ queryKey: pk.families, queryFn: () => q(supabase.from("product_families").select("*").order("name")) });
export const groupsQ = queryOptions({ queryKey: pk.groups, queryFn: () => q(supabase.from("machine_groups").select("*").order("name")) });
export const machinesQ = queryOptions({ queryKey: pk.machines, queryFn: () => q(supabase.from("machines").select("*").order("machine_no")) });
export const routingsQ = queryOptions({ queryKey: pk.routings, queryFn: () => q(supabase.from("routings").select("*")) });
export const runsQ = queryOptions({ queryKey: pk.runs, queryFn: () => q(supabase.from("production_runs").select("*").order("run_date", { ascending: false }).limit(5000)) });

export const periodLabelOf = (p: { year: number; month: number }) =>
  new Date(Date.UTC(p.year, p.month - 1, 1)).toLocaleString("en", { month: "short", year: "numeric", timeZone: "UTC" });

/** Writes a forecast value from `fromPeriod` onward; historic periods are never touched (also enforced in the database). */
export async function setForecastValue(kind: "price" | "cost", entityId: string, scenarioId: string, fromStart: string, value: number,
  periods: { id: string; start_date: string; kind: string }[], companyId: string) {
  const target = periods.filter((p) => p.kind === "forecast" && p.start_date >= fromStart);
  if (!target.length) throw new Error("Pick a forecast period");
  const rows = target.map((p) => kind === "price"
    ? { company_id: companyId, product_id: entityId, period_id: p.id, scenario_id: scenarioId, selling_price: value }
    : { company_id: companyId, material_id: entityId, period_id: p.id, scenario_id: scenarioId, unit_cost: value });
  const { error } = kind === "price"
    ? await supabase.from("product_prices").upsert(rows as never, { onConflict: "product_id,period_id,scenario_id" })
    : await supabase.from("material_costs").upsert(rows as never, { onConflict: "material_id,period_id,scenario_id" });
  if (error) throw new Error(error.message);
  return target.length;
}
