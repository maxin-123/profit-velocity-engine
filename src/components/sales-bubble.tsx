import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Cell } from "recharts";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/kit";
import { money, num } from "@/lib/format";
import type { Agg, TimeUnit } from "@/lib/sales";
import { bubbleMagnitude, entityColors, type BubbleSize } from "@/lib/sales-chart";

type Datum = Agg & { name: string };
export type AxisKey = "unitsPerTime" | "throughput" | "averageThroughputPerUnit" | "averageUnitThroughputMaterial" | "constraintHoursPerUnit";
export interface BubbleAxis { key: AxisKey; label: string; money?: boolean }
const SIZE_LABELS: Record<BubbleSize, string> = { throughput: "Total throughput", constraintHours: "Constraint hours", revenue: "Revenue" };

const axisValue = (d: Datum, axis: BubbleAxis) => { const v = d[axis.key]; return v == null ? "Unavailable" : (axis.money ? money(v) : num(v, 2)); };

export function SalesBubble({ data, sizeKey, unit, onPick, selected, xAxis, yAxis }: { data: Datum[]; sizeKey: BubbleSize; unit: TimeUnit; onPick: (id: string) => void; selected: string | null; xAxis?: BubbleAxis; yAxis?: BubbleAxis }) {
  if (!data.length) return <EmptyState title="No invoice data yet" />;
  const x = xAxis ?? { key: "unitsPerTime" as AxisKey, label: `Units per ${unit}` };
  const y = yAxis ?? { key: "throughput" as AxisKey, label: "Throughput", money: true };
  const colors = entityColors(data.map((d) => d.id));
  const points = data.flatMap((d) => {
    const magnitude = bubbleMagnitude(d, sizeKey);
    if (magnitude == null || d[x.key] == null || d[y.key] == null) return [];
    return [{ ...d, bubbleSize: magnitude }];
  });
  const maximum = Math.max(1, ...points.map((d) => d.bubbleSize));
  const xLabel = x.label;
  return <div className="space-y-2">
    <div className="h-80 min-w-0">
      {points.length === 0 ? <EmptyState title="Constraint time unavailable" /> : <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 24, right: 30, bottom: 28, left: 8 }}>
          <CartesianGrid stroke="var(--border)" />
          <XAxis type="number" dataKey={x.key} name={xLabel} tickFormatter={(v) => (x.money ? money(v, true) : num(v, 1))} label={{ value: xLabel, position: "insideBottom", offset: -18, fontSize: 12, fill: "var(--muted-foreground)" }} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
          <YAxis width={82} type="number" dataKey={y.key} name={y.label} tickFormatter={(v) => (y.money ? money(v, true) : num(v, 2))} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} label={{ value: y.label, angle: -90, position: "insideLeft", fontSize: 12, fill: "var(--muted-foreground)" }} />
          <ZAxis type="number" dataKey="bubbleSize" domain={[0, maximum]} range={[0, 1800]} name={SIZE_LABELS[sizeKey]} />
          <Tooltip cursor={{ strokeDasharray: "3 3" }} content={({ payload }) => {
            const p = payload?.[0]?.payload as Datum | undefined;
            return p ? <div className="max-w-72 rounded-md border bg-popover p-3 text-xs text-popover-foreground shadow">
              <b>{p.name}</b>
              <div className="mt-2">{x.label}: {axisValue(p, x)}</div>
              <div>{y.label}: {axisValue(p, y)}</div>
              <div>Revenue: {money(p.revenue)}</div>
              <div>Total throughput: {money(p.throughput)}</div>
              <div>Average throughput / unit: {p.averageThroughputPerUnit == null ? "Unavailable" : money(p.averageThroughputPerUnit)}</div>
              <div>Average profit velocity: {p.profitVelocity == null ? "Unavailable" : `${money(p.profitVelocity)} / constraint hr`}</div>
              <div>Constraint time consumed: {p.profitVelocity == null ? "Unavailable" : `${num(p.constraintHours, 2)} hr`}</div>
              <div>{`Units per ${unit}`}: {num(p.unitsPerTime, 2)}</div>
              <div className="mt-2 text-muted-foreground">Invoice selling prices · scenario direct costs</div>
            </div> : null;
          }} />
          <Scatter data={points} isAnimationActive={false} onClick={(d) => { const point = d as unknown as { id?: string; payload?: Datum }; const id = point.payload?.id ?? point.id; if (id) onPick(id); }} className="cursor-pointer">
            {points.map((d) => <Cell key={d.id} fill={colors[d.id]} fillOpacity={selected == null || selected === d.id ? 0.75 : 0.25} stroke={colors[d.id]} strokeWidth={selected === d.id ? 3 : 1} />)}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>}
    </div>
    <div className="flex max-h-32 flex-wrap gap-x-3 gap-y-1 overflow-y-auto" aria-label="Chart legend">
      {data.map((d) => <Button key={d.id} variant={selected === d.id ? "secondary" : "ghost"} size="sm" className="h-auto max-w-full justify-start whitespace-normal py-1 text-left" onClick={() => onPick(d.id)} aria-pressed={selected === d.id}>
        <svg width="10" height="10" className="shrink-0" aria-hidden="true"><circle cx="5" cy="5" r="5" fill={colors[d.id]} /></svg>
        <span className="min-w-0 break-words">{d.name}</span>
      </Button>)}
    </div>
  </div>;
}
