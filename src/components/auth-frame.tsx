import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

export function AuthFrame({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <Link to="/" className="mb-10 flex items-center gap-2">
          <div className="grid size-8 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground">A</div>
          <span className="text-sm font-semibold">AndaFlow</span>
        </Link>
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-sm text-muted-foreground">{footer}</div>}
        </div>
      </div>
      <div className="hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <div className="text-xs font-medium uppercase tracking-[0.2em] text-sidebar-primary">Profit Velocity Intelligence</div>
        <div>
          <p className="max-w-md text-2xl font-semibold leading-snug text-sidebar-accent-foreground">
            Connecting operational performance, capital efficiency, and demand conversion directly to financial results.
          </p>
          <div className="mt-10 grid max-w-md grid-cols-3 gap-4 text-sm">
            {[["T", "Price − TVC"], ["PV", "T ÷ constraint hr"], ["Profit", "Σ vol×T − OE"]].map(([k, v]) => (
              <div key={k} className="rounded-md border border-sidebar-border p-3">
                <div className="font-mono text-sidebar-primary">{k}</div>
                <div className="mt-1 text-xs">{v}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="text-xs text-sidebar-foreground/60">Theory of Constraints · Throughput accounting · FP&A</div>
      </div>
    </div>
  );
}
