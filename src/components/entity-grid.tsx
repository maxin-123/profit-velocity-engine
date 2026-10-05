import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { GridTable, Th, Td, Confirm, EmptyState } from "@/components/kit";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface Col {
  key: string;
  label: string;
  type?: "text" | "number" | "bool" | "select";
  options?: { value: string; label: string }[];
  min?: number;
  hint?: string;
  required?: boolean;
  width?: string;
}

type TableName = "products" | "materials" | "resources" | "product_materials" | "product_resource_times";

export function EntityGrid({ table, rows, cols, canEdit, canDelete, deleteLabel, invalidate }: {
  table: TableName; rows: Record<string, unknown>[]; cols: Col[]; canEdit: boolean; canDelete: boolean; deleteLabel?: (r: Record<string, unknown>) => string; invalidate: readonly unknown[][];
}) {
  const qc = useQueryClient();
  const [err, setErr] = useState<Record<string, string>>({});

  async function commit(row: Record<string, unknown>, col: Col, raw: string | boolean) {
    const id = row.id as string;
    let value: unknown = raw;
    if (col.type === "number") {
      const n = Number(raw);
      if (raw === "" || !Number.isFinite(n)) return setErr({ ...err, [id + col.key]: "Enter a number" });
      if (col.min != null && n < col.min) return setErr({ ...err, [id + col.key]: `Min ${col.min}` });
      value = n;
    }
    if (col.required && typeof raw === "string" && !raw.trim()) return setErr({ ...err, [id + col.key]: "Required" });
    setErr((e) => { const n = { ...e }; delete n[id + col.key]; return n; });
    if (String(row[col.key]) === String(value)) return;
    const { error } = await supabase.from(table).update({ [col.key]: value } as never).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Saved");
    invalidate.forEach((k) => qc.invalidateQueries({ queryKey: k }));
  }

  async function remove(id: string) {
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    invalidate.forEach((k) => qc.invalidateQueries({ queryKey: k }));
  }

  if (!rows.length) return <EmptyState title="Nothing here yet" description={canEdit ? "Add a row or import a CSV to get started." : "No records."} />;

  return (
    <GridTable>
      <thead><tr>{cols.map((c) => <Th key={c.key} hint={c.hint} right={c.type === "number"}>{c.label}</Th>)}{canDelete && <Th />}</tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.id as string} className="hover:bg-surface">
          {cols.map((c) => {
            const e = err[(r.id as string) + c.key];
            return (
              <Td key={c.key} right={c.type === "number"} className="py-1">
                {!canEdit ? (c.type === "bool" ? (r[c.key] ? "Yes" : "No") : c.type === "select" ? c.options?.find((o) => o.value === r[c.key])?.label : String(r[c.key] ?? "")) :
                  c.type === "bool" ? <Switch checked={!!r[c.key]} onCheckedChange={(v) => commit(r, c, v)} aria-label={c.label} /> :
                  c.type === "select" ? (
                    <select aria-label={c.label} className="h-7 rounded-md border bg-background px-2 text-sm" defaultValue={String(r[c.key] ?? "")} onChange={(ev) => commit(r, c, ev.target.value)}>
                      {c.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>) : (
                    <div>
                      <Input aria-label={c.label} aria-invalid={!!e} type={c.type === "number" ? "number" : "text"} step="any" defaultValue={String(r[c.key] ?? "")}
                        className={cn("h-7 text-sm", c.type === "number" && "ml-auto w-28 text-right num", c.width, e && "border-negative")}
                        onBlur={(ev) => commit(r, c, ev.target.value)} onKeyDown={(ev) => ev.key === "Enter" && (ev.target as HTMLInputElement).blur()} />
                      {e && <div className="text-xs text-negative">{e}</div>}
                    </div>)}
              </Td>);
          })}
          {canDelete && <Td right className="py-1">
            <Confirm title="Delete row?" description={`${deleteLabel ? deleteLabel(r) : "This row"} will be permanently deleted.`} confirmLabel="Delete" onConfirm={() => remove(r.id as string)}
              trigger={<Button size="icon" variant="ghost" aria-label="Delete"><Trash2 className="size-4 text-negative" /></Button>} />
          </Td>}
        </tr>))}</tbody>
    </GridTable>
  );
}
