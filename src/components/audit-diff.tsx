import type { Json } from "@/integrations/supabase/types";

const SKIP = new Set(["updated_at", "created_at", "company_id"]);

export function diffKeys(before: Json | null, after: Json | null) {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).filter((k) => !SKIP.has(k));
  return keys.filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k])).map((k) => ({ key: k, before: b[k], after: a[k] }));
}

const fmt = (v: unknown) => (v == null ? "∅" : typeof v === "object" ? JSON.stringify(v) : String(v));

export function AuditDiff({ before, after, compact }: { before: Json | null; after: Json | null; compact?: boolean }) {
  const changes = diffKeys(before, after);
  if (!changes.length) return <span className="text-muted-foreground">—</span>;
  const shown = compact ? changes.slice(0, 3) : changes;
  return (
    <div className="space-y-0.5 font-mono text-xs">
      {shown.map((c) => (
        <div key={c.key} className="flex flex-wrap gap-1">
          <span className="text-muted-foreground">{c.key}:</span>
          {before && <span className="rounded bg-negative-soft px-1 text-negative line-through">{fmt(c.before)}</span>}
          {after && <span className="rounded bg-positive-soft px-1 text-positive">{fmt(c.after)}</span>}
        </div>
      ))}
      {compact && changes.length > 3 && <div className="text-muted-foreground">+{changes.length - 3} more</div>}
    </div>
  );
}
