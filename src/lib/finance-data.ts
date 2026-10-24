import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { computeFinance, projectVolume, type VolumeMethod } from "@/lib/finance";
import type { Driver, Tables } from "@/lib/data";

async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p; if (error) throw new Error(error.message); return data as T;
}

export interface FinanceRaw {
  periods: Tables<"periods">[]; products: Tables<"products">[]; invoices: Pick<Tables<"invoice_lines">, "product_id" | "invoice_date" | "quantity" | "unit_price">[];
  prices: Tables<"product_prices">[]; costs: { product_id: string | null; period_id: string | null; material_cost: number | null }[];
  drivers: Driver[]; prior: Tables<"prior_financials">[];
}

export async function loadFinanceRaw(scenarioId: string): Promise<FinanceRaw> {
  const [periods, products, invoices, prices, costs, drivers, prior] = await Promise.all([
    q(supabase.from("periods").select("*").order("start_date")),
    q(supabase.from("products").select("*").eq("active", true).order("sku")),
    q(supabase.from("invoice_lines").select("product_id,invoice_date,quantity,unit_price").limit(20000)),
    q(supabase.from("product_prices").select("*").eq("scenario_id", scenarioId)),
    q(supabase.from("product_material_cost").select("product_id,period_id,material_cost").eq("scenario_id", scenarioId)),
    q(supabase.from("drivers").select("*").eq("scenario_id", scenarioId)),
    q(supabase.from("prior_financials").select("*")),
  ]);
  return { periods, products, invoices, prices, costs, drivers, prior };
}

/** Driver value lookup: per-period value wins over the fixed (period = null) value. */
export function driverSeries(drivers: Driver[], category: string, key: string, H: number, fallback: number, entityId?: string) {
  const rows = drivers.filter((d) => d.category === category && d.key === key && (entityId === undefined || d.entity_id === entityId));
  const fixed = rows.find((r) => r.period == null);
  return Array.from({ length: H }, (_, t) => Number(rows.find((r) => r.period === t + 1)?.value ?? fixed?.value ?? fallback));
}

/** What-if adjustments (percent). Scenario-level `scenario_adj` drivers (price_pct, material_pct) are always applied. */
export interface FinanceAdjust { pricePct?: number; materialPct?: number; volumePct?: number; volumeBy?: Record<string, number> }

export function buildFinance(raw: FinanceRaw, adjust: FinanceAdjust = {}) {
  const hist = raw.periods.filter((p) => p.kind === "historic");
  const fc = raw.periods.filter((p) => p.kind === "forecast");
  const H = fc.length;
  const monthKey = (iso: string) => iso.slice(0, 7);
  const histIdx = new Map(hist.map((p, i) => [monthKey(p.start_date), i]));
  const qty: Record<string, number[]> = {};
  const histRevenue = Array<number>(hist.length).fill(0);
  for (const l of raw.invoices) {
    const i = histIdx.get(monthKey(l.invoice_date)); if (i == null) continue;
    (qty[l.product_id] ??= Array<number>(hist.length).fill(0))[i] += Number(l.quantity);
    histRevenue[i] += Number(l.quantity) * Number(l.unit_price);
  }
  const d = raw.drivers;
  const dist = Array.from({ length: 12 }, (_, m) => Number(d.find((x) => x.category === "distribution" && x.period === m + 1)?.value ?? 100 / 12));
  const adjF = (key: string) => Number(d.find((x) => x.category === "scenario_adj" && x.key === key)?.value ?? 0);
  const years = Math.ceil(H / 12) || 1;
  const products = raw.products.map((p) => {
    const by = (cat: string) => d.filter((x) => x.category === cat && x.entity_id === p.id);
    const perYear = (cat: string, fb: number) => Array.from({ length: years }, (_, y) => Number(by(cat).find((x) => x.period === y + 1)?.value ?? by(cat).find((x) => x.period == null)?.value ?? fb));
    const perMonth = (cat: string) => Array.from({ length: H }, (_, t) => Number(by(cat).find((x) => x.period === t + 1)?.value ?? by(cat).find((x) => x.period == null)?.value ?? 0));
    const volume = projectVolume({
      history: qty[p.id] ?? Array(hist.length).fill(0), months: fc.map((x) => ({ year: x.year, month: x.month })),
      methodByYear: perYear("vol_method", 4) as VolumeMethod[], yoy: perMonth("vol_yoy"), prev: perMonth("vol_prev"), abs: perMonth("vol_abs"),
      annual: perYear("vol_annual", 0), distribution: dist,
    });
    const price = fc.map((x) => Number(raw.prices.find((r) => r.product_id === p.id && r.period_id === x.id)?.selling_price ?? p.price));
    const materialCost = fc.map((x) => Number(raw.costs.find((r) => r.product_id === p.id && r.period_id === x.id)?.material_cost ?? 0));
    const vf = (1 + (adjust.volumePct ?? 0) / 100) * (1 + (adjust.volumeBy?.[p.id] ?? 0) / 100);
    const pf = (1 + adjF("price_pct") / 100) * (1 + (adjust.pricePct ?? 0) / 100);
    const mf = (1 + adjF("material_pct") / 100) * (1 + (adjust.materialPct ?? 0) / 100);
    return { id: p.id, sku: p.sku, name: p.name, volume: volume.map((v) => v * vf), price: price.map((v) => v * pf), materialCost: materialCost.map((v) => v * mf), maxPotential: Number(p.max_potential_units) };
  });
  const s = (k: string, fb: number) => driverSeries(d, "opex_pct", k, H, fb);
  const ic = (k: string, fb: number) => driverSeries(d, "ic", k, H, fb);
  const ar0 = ic("ar_m0", 100), ar1 = ic("ar_m1", 0), ar2 = ic("ar_m2", 0);
  const lastHist = hist[hist.length - 1];
  const priorLine = (line: string) => Number(raw.prior.find((x) => x.period_id === lastHist?.id && x.line === line)?.amount ?? 0);
  const priorRev = hist.map((p, i) => Number(raw.prior.find((x) => x.period_id === p.id && x.line === "revenue")?.amount ?? histRevenue[i]));
  const result = computeFinance({
    months: fc.map((x) => ({ year: x.year, month: x.month })), products,
    opexPct: { conversion: s("conversion_cost", 0), sales: s("sales_marketing", 0), ga: s("general_admin", 0) },
    ic: { arLag: ar0.map((v, t) => [v, ar1[t], ar2[t]] as [number, number, number]), inventory: ic("inventory", 0), prepaid: ic("prepaid", 0), ap: ic("ap", 0), otherPayables: ic("other_payables", 0), depreciationPct: ic("depreciation_pct", 0) },
    opening: { priorRevenue: priorRev.slice(-2), ppe: priorLine("ppe"), startRevenue: priorRev[priorRev.length - 1] ?? 0, otherAssets: priorLine("other_assets") },
  });
  return { ...result, products, forecast: fc, historic: hist, historicRevenue: priorRev, distribution: dist };
}

export type Finance = ReturnType<typeof buildFinance>;
export const lineOf = (f: Finance, key: string) => [...f.pnl, ...f.invested, ...f.memo].find((l) => l.key === key)?.values ?? [];

export async function loadFinanceMany(ids: string[]) {
  const out: Record<string, Finance> = {};
  await Promise.all(ids.map(async (id) => { out[id] = buildFinance(await loadFinanceRaw(id)); }));
  return out;
}

export function useFinance(scenarioId: string | undefined, adjust?: FinanceAdjust) {
  const raw = useQuery({ queryKey: ["finance", scenarioId], enabled: !!scenarioId, queryFn: () => loadFinanceRaw(scenarioId!) });
  return { ...raw, finance: raw.data ? buildFinance(raw.data, adjust) : null };
}
