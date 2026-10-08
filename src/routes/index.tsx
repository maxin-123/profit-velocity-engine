import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AndaFlow — Profit Velocity Intelligence Platform" },
      { name: "description", content: "Choose the product mix that maximises profit per constraint-hour, and see every decision flow into P&L, cash and capital." },
      { property: "og:title", content: "AndaFlow — Profit Velocity Intelligence Platform" },
      { property: "og:description", content: "Theory of Constraints product-mix optimisation and FP&A scenario planning for manufacturers." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }],
  }),
  component: Index,
});

const ROWS = [
  ["SR-07", "Sealed Bearing", 612, 100],
  ["PL-55", "Polymer Valve", 954, 92],
  ["TX-900", "Titanium Bracket", 2370, 88],
  ["CG-31", "Cast Guard", 420, 21],
] as const;

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2">
          <div className="grid size-8 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground">A</div>
          <span className="text-sm font-semibold">AndaFlow</span>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="ghost" size="sm"><Link to="/login">Sign in</Link></Button>
          <Button asChild size="sm"><Link to="/signup">Create company</Link></Button>
        </div>
      </header>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:py-24">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Profit Velocity Intelligence Platform</div>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Sell the mix that earns the most per bottleneck hour.
          </h1>
          <p className="mt-5 max-w-lg text-base text-muted-foreground">
            Connecting operational performance, capital efficiency, and demand conversion directly to financial results — for CFOs, FP&A, sales, production and strategy teams.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg"><Link to="/login">Explore the demo <ArrowRight className="size-4" /></Link></Button>
            <Button asChild size="lg" variant="outline"><Link to="/signup">Start your company</Link></Button>
          </div>
        </div>
        <div className="rounded-lg border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3 text-xs">
            <span className="font-semibold">Ranked by throughput per CNC hour</span>
            <span className="rounded bg-warning-soft px-2 py-0.5 font-medium text-warning">CNC Line 2 · 96% loaded</span>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-muted-foreground">{["#", "Product", "$/C-hr", "Score"].map((h) => <th key={h} className="px-4 py-2 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {ROWS.map(([sku, name, pv, score], i) => (
                <tr key={sku} className="border-t">
                  <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{i + 1}</td>
                  <td className="px-4 py-2.5"><div className="font-medium">{name}</div><div className="font-mono text-xs text-muted-foreground">{sku}</div></td>
                  <td className="px-4 py-2.5 num">${pv}</td>
                  <td className="px-4 py-2.5"><div className="h-1.5 w-24 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${score}%` }} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
