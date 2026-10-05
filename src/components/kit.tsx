import type { ReactNode } from "react";
import { Info, AlertTriangle, Inbox } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Hint({ text, className }: { text: string; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={text} className={cn("inline-flex text-muted-foreground hover:text-foreground", className)}>
          <Info className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs">{text}</TooltipContent>
    </Tooltip>
  );
}

export function Panel({ title, hint, actions, children, className, bodyClass }: { title?: ReactNode; hint?: string; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn("rounded-lg border bg-card", className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">{title}{hint && <Hint text={hint} />}</h2>
          {actions}
        </div>
      )}
      <div className={cn("p-4", bodyClass)}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, delta, hint, invert }: { label: string; value: string; delta?: number | null; hint?: string; invert?: boolean }) {
  const good = delta == null ? null : invert ? delta < 0 : delta >= 0;
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">{label}{hint && <Hint text={hint} />}</div>
      <div className="mt-2 text-2xl font-semibold tracking-tight num">{value}</div>
      {delta != null && (
        <div className={cn("mt-1 inline-flex rounded px-1.5 py-0.5 text-xs font-medium num", good ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative")}>
          {delta > 0 ? "+" : ""}{delta.toFixed(1)}% vs base
        </div>
      )}
    </div>
  );
}

export function Delta({ value, suffix = "%", invert }: { value: number; suffix?: string; invert?: boolean }) {
  const good = invert ? value < 0 : value >= 0;
  return <span className={cn("num", Math.abs(value) < 1e-9 ? "text-muted-foreground" : good ? "text-positive" : "text-negative")}>{value > 0 ? "+" : ""}{value.toFixed(1)}{suffix}</span>;
}

export function LoadingBlock({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-10" />)}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-card px-6 py-12 text-center">
      <Inbox className="size-8 text-muted-foreground" />
      <h3 className="mt-3 text-sm font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <Alert variant="destructive" className="mb-4">
      <AlertTriangle className="size-4" />
      <AlertTitle>Something went wrong</AlertTitle>
      <AlertDescription>{error instanceof Error ? error.message : String(error)}</AlertDescription>
    </Alert>
  );
}

export function Confirm({ trigger, title, description, confirmLabel = "Confirm", onConfirm, destructive = true }: { trigger: ReactNode; title: string; description: string; confirmLabel?: string; onConfirm: () => void; destructive?: boolean }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function GridTable({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-lg border bg-card", className)}>
      <table className="w-full min-w-max border-collapse text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, hint, right, className }: { children?: ReactNode; hint?: string; right?: boolean; className?: string }) {
  return (
    <th scope="col" className={cn("sticky top-0 border-b bg-surface px-3 py-2 text-left text-xs font-semibold text-muted-foreground", right && "text-right", className)}>
      <span className={cn("inline-flex items-center gap-1", right && "flex-row-reverse")}>{children}{hint && <Hint text={hint} />}</span>
    </th>
  );
}
export function Td({ children, right, className, ...rest }: { children?: ReactNode; right?: boolean; className?: string } & React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("border-b grid-cell", right && "text-right", className)} {...rest}>{children}</td>;
}

export function LockedBanner() {
  return (
    <Alert className="mb-4 border-warning bg-warning-soft">
      <AlertTriangle className="size-4 text-warning" />
      <AlertTitle>This scenario is locked</AlertTitle>
      <AlertDescription>Values are read-only. Unlock it from Scenarios to make changes.</AlertDescription>
    </Alert>
  );
}

export const KPI_DEFS = {
  T: "Throughput per unit = Selling price − Totally variable cost (materials + freight + commission).",
  CM: "Contribution margin = Throughput − other variable costs (e.g. variable labor).",
  PV: "Profit Velocity = Throughput ÷ constraint hours per unit (currency per constraint-hour).",
  SCORE: "Velocity Score = PV normalised 0–100 against the best product in the scenario.",
  PROFIT: "Total period profit = Σ(volume × Throughput) − operating expense.",
  CAP: "Constraint capacity (hours/period) caps total volume. Exceeding it triggers a warning.",
  REV: "Revenue = Σ(volume × selling price) after price drivers.",
};
