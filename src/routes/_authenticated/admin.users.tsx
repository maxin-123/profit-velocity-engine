import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, UserPlus, Check, X } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, GridTable, Th, Td, LoadingBlock, ErrorBanner, EmptyState, Confirm, Panel } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CAPABILITIES, permission, type Role } from "@/lib/permissions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({ meta: [{ title: "User Management — AndaFlow" }, { name: "description", content: "Invite users, assign roles and manage access." }, { property: "og:title", content: "User Management — AndaFlow" }, { property: "og:description", content: "Invite users, assign roles and manage access." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Users,
});

const ROLES: Role[] = ["admin", "analyst", "viewer"];

function Users() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("viewer");
  const users = useQuery({
    queryKey: ["admin-users"], enabled: ws.role === "admin",
    queryFn: async () => {
      const [{ data: p, error }, { data: r }] = await Promise.all([supabase.from("profiles").select("*").order("created_at"), supabase.from("user_roles").select("*")]);
      if (error) throw error;
      return (p ?? []).map((x) => ({ ...x, role: (r ?? []).find((y) => y.user_id === x.id)?.role as Role | undefined }));
    },
  });
  const invites = useQuery({
    queryKey: ["invites"], enabled: ws.role === "admin",
    queryFn: async () => { const { data, error } = await supabase.from("invites").select("*").is("accepted_at", null).order("created_at", { ascending: false }); if (error) throw error; return data; },
  });
  if (ws.role !== "admin") return <EmptyState title="Admins only" description="You don't have permission to manage users." />;
  if (users.error) return <ErrorBanner error={users.error} />;
  if (!users.data) return <LoadingBlock />;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin-users"] }); qc.invalidateQueries({ queryKey: ["invites"] }); };
  const list = users.data.filter((u) => `${u.full_name} ${u.email}`.toLowerCase().includes(search.toLowerCase()));
  const inviteLink = (t: string) => `${window.location.origin}/signup?invite=${t}`;

  async function setUserRole(userId: string, r: Role) {
    const { error } = await supabase.from("user_roles").update({ role: r }).eq("user_id", userId);
    if (error) toast.error(error.message.includes("at least one") ? "A company must keep at least one Admin" : error.message); else toast.success("Role updated");
    refresh();
  }
  async function setActive(userId: string, active: boolean) {
    const { error } = await supabase.from("profiles").update({ is_active: active }).eq("id", userId);
    if (error) toast.error(error.message); else toast.success(active ? "User reactivated" : "User deactivated");
    refresh();
  }
  async function invite() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast.error("Enter a valid email");
    const { data, error } = await supabase.from("invites").insert({ email: email.trim().toLowerCase(), role, company_id: ws.company.id, created_by: ws.userId }).select().single();
    if (error) return toast.error(error.message);
    await navigator.clipboard?.writeText(inviteLink(data.token)).catch(() => {});
    toast.success("Invite created — link copied to clipboard");
    setOpen(false); setEmail(""); refresh();
  }

  return (
    <div>
      <PageHeader title="User Management" description="Invite teammates, assign roles and deactivate access."
        actions={<Button size="sm" onClick={() => setOpen(true)}><UserPlus className="size-4" />Invite user</Button>} />
      <Input placeholder="Search by name or email" aria-label="Search users" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-3 max-w-sm" />
      <GridTable>
        <thead><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Status</Th><Th right>Actions</Th></tr></thead>
        <tbody>{list.map((u) => (
          <tr key={u.id}>
            <Td className="font-medium">{u.full_name || "—"}{u.id === ws.userId && <Badge variant="secondary" className="ml-2">You</Badge>}</Td>
            <Td className="text-muted-foreground">{u.email}</Td>
            <Td>
              <Select value={u.role} onValueChange={(v) => setUserRole(u.id, v as Role)}>
                <SelectTrigger className="h-8 w-32 capitalize" aria-label={`Role for ${u.email}`}><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>)}</SelectContent>
              </Select>
            </Td>
            <Td>{u.is_active ? <Badge className="bg-positive-soft text-positive">Active</Badge> : <Badge variant="outline">Deactivated</Badge>}</Td>
            <Td right>{u.id !== ws.userId && (u.is_active
              ? <Confirm title="Deactivate user?" description={`${u.email} will lose access immediately.`} confirmLabel="Deactivate" onConfirm={() => setActive(u.id, false)} trigger={<Button size="sm" variant="outline">Deactivate</Button>} />
              : <Button size="sm" variant="outline" onClick={() => setActive(u.id, true)}>Reactivate</Button>)}</Td>
          </tr>))}</tbody>
      </GridTable>

      {!!invites.data?.length && (
        <Panel title="Pending invites" className="mt-6" bodyClass="p-0">
          <GridTable className="rounded-none border-0">
            <thead><tr><Th>Email</Th><Th>Role</Th><Th>Created</Th><Th right>Link</Th></tr></thead>
            <tbody>{invites.data.map((i) => (
              <tr key={i.id}><Td>{i.email}</Td><Td className="capitalize">{i.role}</Td><Td className="text-muted-foreground">{new Date(i.created_at).toLocaleDateString()}</Td>
                <Td right><div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard?.writeText(inviteLink(i.token)); toast.success("Link copied"); }}><Copy className="size-3.5" />Copy</Button>
                  <Confirm title="Revoke invite?" description={`The invite for ${i.email} will stop working.`} confirmLabel="Revoke"
                    onConfirm={async () => { await supabase.from("invites").delete().eq("id", i.id); refresh(); }} trigger={<Button size="sm" variant="ghost">Revoke</Button>} />
                </div></Td></tr>))}</tbody>
          </GridTable>
        </Panel>)}

      <Panel title="Permissions matrix" className="mt-6" bodyClass="p-0">
        <GridTable className="rounded-none border-0">
          <thead><tr><Th>Capability</Th>{ROLES.map((r) => <Th key={r} className="capitalize">{r}</Th>)}</tr></thead>
          <tbody>{CAPABILITIES.map((c) => (
            <tr key={c.key}><Td>{c.label}</Td>{ROLES.map((r) => { const p = permission(r, c.key); return (
              <Td key={r}>{p === true ? <Check className="size-4 text-positive" aria-label="Allowed" /> : p === "own" ? <span className="text-xs text-positive">Own only</span> : <X className="size-4 text-muted-foreground" aria-label="Not allowed" />}</Td>); })}</tr>))}</tbody>
        </GridTable>
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Invite user</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="ie">Email</Label><Input id="ie" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Role</Label>
              <Select value={role} onValueChange={(v) => setRole(v as Role)}><SelectTrigger className="capitalize"><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>)}</SelectContent></Select></div>
            <p className="text-xs text-muted-foreground">You'll get a sign-up link to send them. They must sign up with this exact email.</p>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={invite}>Create invite</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
