// Module E finance engine — P&L + Invested Capital only. Pure functions, no I/O.
// All arrays indexed by forecast month t = 0..H-1 unless stated otherwise.

export type VolumeMethod = 1 | 2 | 3 | 4; // 1 YOY, 2 % from previous period, 3 absolute, 4 annual growth × distribution
export const METHOD_LABEL: Record<VolumeMethod, string> = { 1: "YOY growth", 2: "% growth from previous period", 3: "Absolute amounts", 4: "Annual growth rate × distribution %" };

export interface Month { year: number; month: number }
export interface VolumeInput {
  history: number[];            // monthly quantities for the historic months (oldest → newest)
  months: Month[];              // forecast months
  methodByYear: VolumeMethod[]; // per forecast year (12-month block from forecast start)
  yoy: number[];                // % per forecast month
  prev: number[];               // % per forecast month
  abs: number[];                // units per forecast month
  annual: number[];             // % per forecast year
  distribution: number[];       // 12 values, Jan..Dec, %, must sum to 100
}

export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export function validatePct100(values: number[], label: string) {
  const s = sum(values);
  return Math.abs(s - 100) < 1e-6 ? null : `${label} must total 100% (currently ${s.toFixed(2)}%)`;
}

/** Projects monthly sales volume for one product. */
export function projectVolume(v: VolumeInput): number[] {
  const out: number[] = [];
  const series = [...v.history]; // grows as we forecast; series[len-12] = same month last year
  for (let t = 0; t < v.months.length; t++) {
    const y = Math.floor(t / 12);
    const method = v.methodByYear[y] ?? v.methodByYear[v.methodByYear.length - 1] ?? 4;
    const n = series.length;
    let q = 0;
    if (method === 1) q = (series[n - 12] ?? 0) * (1 + (v.yoy[t] ?? 0) / 100);
    else if (method === 2) q = (series[n - 1] ?? 0) * (1 + (v.prev[t] ?? 0) / 100);
    else if (method === 3) q = v.abs[t] ?? 0;
    else {
      // annual qty = prior 12 months × (1 + g); monthly = annual × distribution % of the calendar month
      const blockStart = n - (t % 12) - 12;
      const prior = sum(series.slice(Math.max(0, blockStart), blockStart + 12));
      const annual = prior * (1 + (v.annual[y] ?? 0) / 100);
      q = annual * ((v.distribution[v.months[t].month - 1] ?? 0) / 100);
    }
    out.push(q); series.push(q);
  }
  return out;
}

/** Annual growth example helper: annual qty × distribution. */
export function distribute(annualQty: number, distribution: number[]) {
  return distribution.map((d) => (annualQty * d) / 100);
}

export interface ProductFinance { id: string; volume: number[]; price: number[]; materialCost: number[] }
export interface ICDrivers {
  arLag: [number, number, number][]; // per t: % collected in month, +1, +2
  inventory: number[]; prepaid: number[]; ap: number[]; otherPayables: number[]; // multiples
  depreciationPct: number[];         // % of previous PP&E per month
}
export interface Opening {
  priorRevenue: number[];   // last historic months' revenue (newest last) for AR lag
  ppe: number;              // closing PP&E of last historic month
  startRevenue: number;     // revenue of the starting (last historic) month — PP&E / other-asset intensity base (monthly)
  otherAssets: number;
}
export interface FinanceInput {
  months: Month[];
  products: ProductFinance[];
  opexPct: { conversion: number[]; sales: number[]; ga: number[] };
  ic: ICDrivers;
  opening: Opening;
}
export interface Line { key: string; label: string; values: number[]; bold?: boolean; stock?: boolean }

export function computeFinance(f: FinanceInput) {
  const H = f.months.length;
  const z = () => Array<number>(H).fill(0);
  const revenue = z(), direct = z();
  for (const p of f.products) for (let t = 0; t < H; t++) {
    revenue[t] += (p.volume[t] ?? 0) * (p.price[t] ?? 0);
    direct[t] += (p.volume[t] ?? 0) * (p.materialCost[t] ?? 0);
  }
  const throughput = revenue.map((r, t) => r - direct[t]);
  const conversion = revenue.map((r, t) => (r * (f.opexPct.conversion[t] ?? 0)) / 100);
  const sales = revenue.map((r, t) => (r * (f.opexPct.sales[t] ?? 0)) / 100);
  const ga = revenue.map((r, t) => (r * (f.opexPct.ga[t] ?? 0)) / 100);
  const opex = conversion.map((c, t) => c + sales[t] + ga[t]);
  const op = throughput.map((x, t) => x - opex[t]);

  const prevRev = (t: number, k: number) => (t - k >= 0 ? revenue[t - k] : f.opening.priorRevenue[f.opening.priorRevenue.length + (t - k)] ?? 0);
  const ar = z().map((_, t) => {
    const [m0, m1] = f.ic.arLag[t] ?? [100, 0, 0];
    return prevRev(t, 0) * (1 - m0 / 100) + prevRev(t, 1) * (1 - (m0 + m1) / 100);
  });
  const inventory = direct.map((d, t) => d * (f.ic.inventory[t] ?? 0));
  const prepaid = conversion.map((c, t) => (c + ga[t]) * (f.ic.prepaid[t] ?? 0));
  const ap = direct.map((d, t) => d * (f.ic.ap[t] ?? 0));
  const otherPay = conversion.map((c, t) => (c + ga[t]) * (f.ic.otherPayables[t] ?? 0));
  const intensity = f.opening.startRevenue > 0 ? f.opening.ppe / f.opening.startRevenue : 0;
  const oaIntensity = f.opening.startRevenue > 0 ? f.opening.otherAssets / f.opening.startRevenue : 0;
  const ppe = z(), dep = z(), capex = z();
  for (let t = 0; t < H; t++) {
    const prev = t === 0 ? f.opening.ppe : ppe[t - 1];
    dep[t] = (prev * (f.ic.depreciationPct[t] ?? 0)) / 100;
    ppe[t] = intensity * revenue[t];            // required PP&E
    capex[t] = ppe[t] - prev + dep[t];
  }
  const otherAssets = revenue.map((r) => oaIntensity * r);
  // Invested Capital = AR + Inventory + Pre-paid − AP − Other payables + PP&E + Other assets.
  // Note: the source spec omitted Pre-paid Expenses in the formula but defines it as a driver; it is included here.
  const ic = ar.map((v, t) => v + inventory[t] + prepaid[t] - ap[t] - otherPay[t] + ppe[t] + otherAssets[t]);

  const pnl: Line[] = [
    { key: "revenue", label: "Revenues", values: revenue, bold: true },
    { key: "direct_cost", label: "Direct cost (materials)", values: direct.map((v) => -v) },
    { key: "throughput", label: "Total throughput", values: throughput, bold: true },
    { key: "conversion_cost", label: "Conversion cost", values: conversion.map((v) => -v) },
    { key: "sales_marketing", label: "Sales & marketing", values: sales.map((v) => -v) },
    { key: "general_admin", label: "General & admin", values: ga.map((v) => -v) },
    { key: "opex", label: "Operating expenses", values: opex.map((v) => -v), bold: true },
    { key: "operating_profit", label: "Operating profit", values: op, bold: true },
  ];
  const invested: Line[] = [
    { key: "ar", label: "Accounts receivable", values: ar, stock: true },
    { key: "inventory", label: "Inventory", values: inventory, stock: true },
    { key: "prepaid", label: "Pre-paid expenses", values: prepaid, stock: true },
    { key: "ap", label: "Accounts payable", values: ap.map((v) => -v), stock: true },
    { key: "other_payables", label: "Other payables", values: otherPay.map((v) => -v), stock: true },
    { key: "ppe", label: "PP&E", values: ppe, stock: true },
    { key: "other_assets", label: "Other assets", values: otherAssets, stock: true },
    { key: "ic", label: "Invested capital", values: ic, bold: true, stock: true },
  ];
  const memo: Line[] = [
    { key: "depreciation", label: "Depreciation (maintenance capex)", values: dep },
    { key: "capex", label: "Capex", values: capex },
  ];
  const avgIC = H ? sum(ic) / H : 0;
  const roic = avgIC > 0 ? (sum(op) * (12 / Math.max(1, H))) / avgIC : 0; // annualised operating profit ÷ average IC (pre-tax)
  return { pnl, invested, memo, totals: { revenue: sum(revenue), throughput: sum(throughput), operatingProfit: sum(op), avgIC, closingIC: ic[H - 1] ?? 0, roic } };
}
