import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, GridTable, Th, Td, LoadingBlock, ErrorBanner, EmptyState } from "@/components/kit";
import { AuditDiff, diffKeys } from "@/components/audit-diff";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { exportCSV } from "@/lib/export";
import type { Tables } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  head: () => ({ meta: [{ title: "Audit Log — AndaFlow" }, { name: "description", content: "Append-only record of every change." }, { property: "og:title", content: "Audit Log — AndaFlow" }, { property: "og:description", content: "Append-only record of every change." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Audit,
});

const ENTITIES = ["all", "scenarios", "drivers", "products", "materials", "product_materials", "resources", "product_resource_times", "profiles", "user_roles", "invites", "companies", "session"];
const ACTIONS = ["all", "create", "update", "delete", "login", "logout", "lock", "unlock", "role_change"];

function Audit() {
  const ws = useWorkspace();
  const [entity, setEntity] = useState("all");
  const [action, setAction] = useState("all");
  const [user, setUser] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [detail, setDetail] = useState<Tables<"audit_logs"> | null>(null);
  const people = useQuery({ queryKey: ["admin-users-lite"], queryFn: async () => (await supabase.from("profiles").select("id, full_name, email")).data ?? [] });
  const logs = useQuery({
    queryKey: ["audit", entity, action, user, from, to], enabled: ws.can("audit"),
    queryFn: async () => {
      let q = supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500);
      if (entity !== "all") q = q.eq("entity", entity);
      if (action !== "all") q = q.eq("action", action);
      if (user !== "all") q = q.eq("user_id", user);
      if (from) q = q.gte("created_at", new Date(from).toISOString());
      if (to) q = q.lte("created_at", new Date(to + "T23:59:59").toISOString());
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });
  if (!ws.can("audit")) return <EmptyState title="Admins only" description="You don't have permission to view the audit log." />;
  const who = (id: string | null) => people.data?.find((p) => p.id === id)?.email ?? (id ? id.slice(0, 8) : "system");

  return (
    <div>
      <PageHeader title="Audit Log" description="Every create, update, delete, login, role change, lock and unlock. Entries can't be edited."
        actions={<Button size="sm" variant="outline" disabled={!logs.data?.length} onClick={() => exportCSV(logs.data!.map((l) => ({
          time: l.created_at, user: who(l.user_id), entity: l.entity, entity_id: l.entity_id, action: l.action, ip: l.ip,
          changes: diffKeys(l.before, l.after).map((c) => `${c.key}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`).join("; "),
        })), "audit-log")}><Download className="size-4" />Export CSV</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Select value={user} onValueChange={setUser}><SelectTrigger className="w-56" aria-label="User"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All users</SelectItem>{people.data?.map((p) => <SelectItem key={p.id} value={p.id}>{p.email}</SelectItem>)}</SelectContent></Select>
        <Select value={entity} onValueChange={setEntity}><SelectTrigger className="w-48" aria-label="Entity"><SelectValue /></SelectTrigger>
          <SelectContent>{ENTITIES.map((e) => <SelectItem key={e} value={e}>{e === "all" ? "All entities" : e}</SelectItem>)}</SelectContent></Select>
        <Select value={action} onValueChange={setAction}><SelectTrigger className="w-40" aria-label="Action"><SelectValue /></SelectTrigger>
          <SelectContent>{ACTIONS.map((e) => <SelectItem key={e} value={e}>{e === "all" ? "All actions" : e}</SelectItem>)}</SelectContent></Select>
        <Input type="date" aria-label="From date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input type="date" aria-label="To date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      <ErrorBanner error={logs.error} />
      {logs.isLoading ? <LoadingBlock rows={6} /> : !logs.data?.length ? <EmptyState title="No entries match" /> : (
        <GridTable>
          <thead><tr><Th>When</Th><Th>User</Th><Th>Entity</Th><Th>Action</Th><Th>Changes</Th><Th>IP</Th></tr></thead>
          <tbody>{logs.data.map((l) => (
            <tr key={l.id} className="cursor-pointer hover:bg-surface" onClick={() => setDetail(l)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setDetail(l)}>
              <Td className="whitespace-nowrap text-muted-foreground">{new Date(l.created_at).toLocaleString()}</Td>
              <Td>{who(l.user_id)}</Td><Td>{l.entity}</Td><Td><Badge variant="outline">{l.action}</Badge></Td>
              <Td><AuditDiff before={l.before} after={l.after} compact /></Td><Td className="font-mono text-xs text-muted-foreground">{l.ip ?? "—"}</Td>
            </tr>))}</tbody>
        </GridTable>)}
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle>{detail?.entity} · {detail?.action}</SheetTitle></SheetHeader>
          {detail && <div className="space-y-3 px-4 text-sm">
            <div className="text-muted-foreground">{new Date(detail.created_at).toLocaleString()} by {who(detail.user_id)}</div>
            <AuditDiff before={detail.before} after={detail.after} />
          </div>}
        </SheetContent>
      </Sheet>
    </div>
  );
}
