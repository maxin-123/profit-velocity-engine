// Profit Velocity calculation engine — pure functions, no I/O.
// Definitions (brief §2):
//   T  = price − totally variable cost (materials + freight + commission)
//   CM = T − other variable costs (variable labor)
//   PV = T ÷ constraint hours per unit (currency per constraint-hour)
//   Score = PV normalised 0–100 against the best product
//   Profit = Σ(volume × T) − operating expense

export interface EngineProduct {
  id: string;
  sku: string;
  name: string;
  price: number;
  freight: number;
  commission: number;
  variableLabor: number;
  constraintMinutes: number;
  bom: { materialId: string; qty: number }[];
}
export interface EngineMaterial {
  id: string;
  code: string;
  name: string;
  unitCost: number;
  currency: string;
}
export interface EngineDrivers {
  pricePct: Record<string, number>; // productId -> % delta
  materialPct: Record<string, number>; // materialId -> % delta
  inflationPct: Record<string, number>; // materialId -> annual %
  fx: Record<string, number>; // currency -> rate to company currency
  mix: Record<string, number>; // productId -> % of total volume
  totalVolume: number[]; // 12 periods
  overhead: number[]; // 12 periods
  wc?: { dso: number; dio: number; dpo: number }; // working-capital days
}
export interface PreviewAdjust {
  pricePct?: number;
  materialPct?: number;
  volumePct?: number;
  mixDelta?: Record<string, number>; // productId -> percentage points
}
export interface EngineInput {
  products: EngineProduct[];
  materials: EngineMaterial[];
  drivers: EngineDrivers;
  constraintCapacityHours: number; // per period
  adjust?: PreviewAdjust;
}

export interface ProductResult {
  id: string;
  sku: string;
  name: string;
  price: number;
  materialCost: number;
  tvc: number;
  throughput: number;
  cm: number;
  constraintMinutes: number;
  pv: number;
  score: number;
  rank: number;
  mixPct: number;
  annualVolume: number;
  annualRevenue: number;
  annualThroughput: number;
  annualCM: number;
  constraintHours: number;
}
export interface PeriodResult {
  period: number;
  volume: number;
  revenue: number;
  materials: number;
  freightCommission: number;
  throughput: number;
  variableLabor: number;
  cm: number;
  overhead: number;
  profit: number;
  constraintHours: number;
}
export interface EngineResult {
  products: ProductResult[];
  periods: PeriodResult[];
  totals: {
    revenue: number;
    materials: number;
    throughput: number;
    cm: number;
    overhead: number;
    profit: number;
    volume: number;
    avgPV: number;
    velocityScore: number;
    constraintHours: number;
    capacityHours: number;
    utilization: number;
  };
  overCapacity: boolean;
  mixSum: number;
  wc: { dso: number; dio: number; dpo: number };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function throughputPerUnit(price: number, tvc: number) {
  return price - tvc;
}
export function contributionMargin(t: number, otherVariable: number) {
  return t - otherVariable;
}
export function profitVelocity(t: number, constraintMinutes: number) {
  if (constraintMinutes <= 0) return 0;
  return t / (constraintMinutes / 60);
}
export function velocityScores(pvs: number[]) {
  const best = Math.max(0, ...pvs);
  return pvs.map((pv) => (best > 0 ? Math.max(0, Math.min(100, (pv / best) * 100)) : 0));
}

export function materialUnitCost(
  m: EngineMaterial,
  d: EngineDrivers,
  period: number,
  extraPct = 0,
) {
  const delta = (d.materialPct[m.id] ?? 0) / 100;
  const infl = ((d.inflationPct[m.id] ?? 0) / 100) * ((period - 1) / 12);
  const fx = d.fx[m.currency] ?? 1;
  return m.unitCost * (1 + delta) * (1 + infl) * (1 + extraPct / 100) * fx;
}

export function normalisedMix(products: EngineProduct[], mix: Record<string, number>, delta?: Record<string, number>) {
  const raw = products.map((p) => Math.max(0, (mix[p.id] ?? 0) + (delta?.[p.id] ?? 0)));
  const sum = raw.reduce((a, b) => a + b, 0);
  return { shares: raw.map((r) => (sum > 0 ? r / sum : 0)), sum };
}

export function computeScenario(input: EngineInput): EngineResult {
  const { products, materials, drivers: d, adjust = {} } = input;
  const matById = new Map(materials.map((m) => [m.id, m]));
  const { shares, sum: mixSum } = normalisedMix(products, d.mix, adjust.mixDelta);
  const volFactor = 1 + (adjust.volumePct ?? 0) / 100;
  const priceAdj = adjust.pricePct ?? 0;
  const matAdj = adjust.materialPct ?? 0;

  const unitAt = (p: EngineProduct, period: number) => {
    const price = p.price * (1 + (d.pricePct[p.id] ?? 0) / 100) * (1 + priceAdj / 100);
    const materialCost = p.bom.reduce((acc, b) => {
      const m = matById.get(b.materialId);
      return m ? acc + b.qty * materialUnitCost(m, d, period, matAdj) : acc;
    }, 0);
    const tvc = materialCost + p.freight + p.commission;
    const t = throughputPerUnit(price, tvc);
    const cm = contributionMargin(t, p.variableLabor);
    return { price, materialCost, tvc, t, cm };
  };

  const agg = products.map(() => ({ vol: 0, rev: 0, t: 0, cm: 0, hrs: 0 }));
  const periods: PeriodResult[] = [];
  for (let period = 1; period <= 12; period++) {
    const total = (d.totalVolume[period - 1] ?? 0) * volFactor;
    const pr: PeriodResult = {
      period, volume: 0, revenue: 0, materials: 0, freightCommission: 0, throughput: 0,
      variableLabor: 0, cm: 0, overhead: d.overhead[period - 1] ?? 0, profit: 0, constraintHours: 0,
    };
    products.forEach((p, i) => {
      const v = total * shares[i];
      const u = unitAt(p, period);
      pr.volume += v;
      pr.revenue += v * u.price;
      pr.materials += v * u.materialCost;
      pr.freightCommission += v * (p.freight + p.commission);
      pr.throughput += v * u.t;
      pr.variableLabor += v * p.variableLabor;
      pr.cm += v * u.cm;
      pr.constraintHours += (v * p.constraintMinutes) / 60;
      agg[i].vol += v; agg[i].rev += v * u.price; agg[i].t += v * u.t; agg[i].cm += v * u.cm;
      agg[i].hrs += (v * p.constraintMinutes) / 60;
    });
    pr.profit = pr.throughput - pr.overhead;
    periods.push(pr);
  }

  // per-unit metrics from period 1 (base unit economics)
  const unit = products.map((p) => unitAt(p, 1));
  const pvs = products.map((p, i) => profitVelocity(unit[i].t, p.constraintMinutes));
  const scores = velocityScores(pvs);
  const order = [...pvs.keys()].sort((a, b) => pvs[b] - pvs[a]);
  const rankOf = new Map(order.map((idx, r) => [idx, r + 1]));

  const productResults: ProductResult[] = products.map((p, i) => ({
    id: p.id, sku: p.sku, name: p.name,
    price: unit[i].price, materialCost: unit[i].materialCost, tvc: unit[i].tvc,
    throughput: unit[i].t, cm: unit[i].cm, constraintMinutes: p.constraintMinutes,
    pv: pvs[i], score: scores[i], rank: rankOf.get(i) ?? 0, mixPct: shares[i] * 100,
    annualVolume: agg[i].vol, annualRevenue: agg[i].rev, annualThroughput: agg[i].t,
    annualCM: agg[i].cm, constraintHours: agg[i].hrs,
  }));

  const sumP = (k: keyof PeriodResult) => periods.reduce((a, p) => a + (p[k] as number), 0);
  const constraintHours = sumP("constraintHours");
  const capacityHours = input.constraintCapacityHours * 12;
  const throughput = sumP("throughput");
  const avgPV = constraintHours > 0 ? throughput / constraintHours : 0;
  const bestPV = Math.max(0, ...pvs);
  return {
    products: productResults,
    periods,
    totals: {
      revenue: sumP("revenue"), materials: sumP("materials"), throughput, cm: sumP("cm"),
      overhead: sumP("overhead"), profit: sumP("profit"), volume: sumP("volume"),
      avgPV, velocityScore: bestPV > 0 ? Math.min(100, (avgPV / bestPV) * 100) : 0,
      constraintHours, capacityHours,
      utilization: capacityHours > 0 ? constraintHours / capacityHours : 0,
    },
    overCapacity: periods.some((p) => p.constraintHours > input.constraintCapacityHours + 1e-6),
    mixSum,
    wc: { dso: d.wc?.dso ?? 45, dio: d.wc?.dio ?? 30, dpo: d.wc?.dpo ?? 35 },
  };
}

/** Greedy TOC allocation: fill constraint capacity by PV rank, up to each product's planned demand. */
export function optimalMix(result: EngineResult, capacityHoursPerPeriod: number) {
  const ranked = [...result.products].filter((p) => p.throughput > 0).sort((a, b) => b.pv - a.pv);
  let remaining = capacityHoursPerPeriod;
  const plan = ranked.map((p) => {
    const demand = p.annualVolume / 12;
    const hrsPerUnit = p.constraintMinutes / 60;
    const maxUnits = hrsPerUnit > 0 ? remaining / hrsPerUnit : demand;
    const units = Math.max(0, Math.min(demand, maxUnits));
    remaining -= units * hrsPerUnit;
    return { id: p.id, sku: p.sku, name: p.name, pv: p.pv, demand, units, throughput: units * p.throughput };
  });
  const totalUnits = plan.reduce((a, p) => a + p.units, 0);
  return {
    plan: plan.map((p) => ({ ...p, mixPct: totalUnits > 0 ? (p.units / totalUnits) * 100 : 0 })),
    monthlyThroughput: plan.reduce((a, p) => a + p.throughput, 0),
    unusedHours: Math.max(0, remaining),
  };
}

// ---------- Financial statements ----------
export const FIN_ASSUMPTIONS = {
  daPctOfOverhead: 0.08,
  taxRate: 0.25,
  dso: 45,
  dio: 30,
  dpo: 35,
  capexPerPeriod: 25000,
  openingCash: 1_500_000,
  openingFixedAssets: 4_000_000,
  equity: 3_000_000,
};

export interface StatementLine {
  key: string;
  label: string;
  values: number[];
  total: number;
  bold?: boolean;
  drill?: "products" | "materials";
}

export function buildStatements(r: EngineResult) {
  const A = FIN_ASSUMPTIONS;
  const P = r.periods;
  const line = (key: string, label: string, values: number[], opts: Partial<StatementLine> = {}, isStock = false): StatementLine => ({
    key, label, values, total: isStock ? values[values.length - 1] : values.reduce((a, b) => a + b, 0), ...opts,
  });
  const revenue = P.map((p) => p.revenue);
  const materials = P.map((p) => -p.materials);
  const fc = P.map((p) => -p.freightCommission);
  const throughput = P.map((p) => p.throughput);
  const labor = P.map((p) => -p.variableLabor);
  const cm = P.map((p) => p.cm);
  const opex = P.map((p) => -(p.overhead - p.variableLabor));
  const ebitda = P.map((p) => p.profit);
  const da = P.map((p) => -p.overhead * A.daPctOfOverhead);
  const ebit = ebitda.map((v, i) => v + da[i]);
  const tax = ebit.map((v) => -Math.max(0, v) * A.taxRate);
  const net = ebit.map((v, i) => v + tax[i]);

  const pnl: StatementLine[] = [
    line("revenue", "Revenue", revenue, { bold: true, drill: "products" }),
    line("materials", "Materials (TVC)", materials, { drill: "materials" }),
    line("freight", "Freight & commission (TVC)", fc),
    line("throughput", "Throughput", throughput, { bold: true, drill: "products" }),
    line("labor", "Variable labor", labor),
    line("cm", "Contribution margin", cm, { bold: true }),
    line("opex", "Operating expense (net of variable labor)", opex),
    line("ebitda", "Operating profit (EBITDA)", ebitda, { bold: true }),
    line("da", "Depreciation & amortisation", da),
    line("ebit", "EBIT", ebit),
    line("tax", "Income tax", tax),
    line("net", "Net income", net, { bold: true }),
  ];

  const W = r.wc ?? { dso: A.dso, dio: A.dio, dpo: A.dpo };
  const ar = P.map((p) => (p.revenue * W.dso) / 30);
  const inv = P.map((p) => (p.materials * W.dio) / 30);
  const ap = P.map((p) => (p.materials * W.dpo) / 30);
  const nwc = ar.map((v, i) => v + inv[i] - ap[i]);
  const dNwc = nwc.map((v, i) => -(v - (i === 0 ? v : nwc[i - 1])));
  const addDa = da.map((v) => -v);
  const cfo = net.map((v, i) => v + addDa[i] + dNwc[i]);
  const capex = P.map(() => -A.capexPerPeriod);
  const fcf = cfo.map((v, i) => v + capex[i]);
  const cash: number[] = [];
  fcf.forEach((v, i) => cash.push((i === 0 ? A.openingCash : cash[i - 1]) + v));

  const cashflow: StatementLine[] = [
    line("net", "Net income", net),
    line("da", "Add back D&A", addDa),
    line("nwc", "Change in working capital", dNwc),
    line("cfo", "Cash from operations", cfo, { bold: true }),
    line("capex", "Capital expenditure", capex),
    line("fcf", "Free cash flow", fcf, { bold: true }),
    line("cash", "Closing cash", cash, { bold: true }, true),
  ];

  const fixed: number[] = [];
  capex.forEach((c, i) => fixed.push((i === 0 ? A.openingFixedAssets : fixed[i - 1]) - c + da[i]));
  const totalAssets = cash.map((c, i) => c + ar[i] + inv[i] + fixed[i]);
  const retained = totalAssets.map((t, i) => t - ap[i] - A.equity);
  const balance: StatementLine[] = [
    line("cash", "Cash", cash, {}, true),
    line("ar", "Accounts receivable", ar, {}, true),
    line("inv", "Inventory", inv, {}, true),
    line("fixed", "Fixed assets (net)", fixed, {}, true),
    line("assets", "Total assets", totalAssets, { bold: true }, true),
    line("ap", "Accounts payable", ap, {}, true),
    line("equity", "Paid-in equity", P.map(() => A.equity), {}, true),
    line("retained", "Retained earnings", retained, {}, true),
    line("le", "Total liabilities & equity", totalAssets, { bold: true }, true),
  ];
  return { pnl, cashflow, balance };
}

export function variance(a: number, b: number) {
  const abs = a - b;
  const pct = b !== 0 ? (abs / Math.abs(b)) * 100 : 0;
  return { abs, pct };
}
