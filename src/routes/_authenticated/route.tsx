import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app-shell";
import { WorkspaceProvider, meQ } from "@/components/workspace";
import { LoadingBlock, ErrorBanner } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/login" });
    return { user: data.user };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const me = useQuery(meQ);
  if (me.isLoading) return <div className="p-8"><LoadingBlock /></div>;
  if (me.error) return <div className="p-8"><ErrorBanner error={me.error} /></div>;
  const d = me.data!;
  if (!d.profile || !d.company || !d.role) return <Onboarding meta={d.user.user_metadata as Record<string, string>} />;
  if (!d.profile.is_active) {
    return (
      <div className="grid min-h-screen place-items-center p-8 text-center">
        <div><h1 className="text-lg font-semibold">Your account is deactivated</h1><p className="mt-2 text-sm text-muted-foreground">Contact your company Admin to regain access.</p>
          <Button className="mt-4" variant="outline" onClick={() => supabase.auth.signOut()}>Sign out</Button></div>
      </div>
    );
  }
  return (
    <WorkspaceProvider me={{ user: d.user, profile: d.profile, role: d.role, company: d.company }}>
      <AppShell><Outlet /></AppShell>
    </WorkspaceProvider>
  );
}

function Onboarding({ meta }: { meta: Record<string, string> }) {
  const qc = useQueryClient();
  const [company, setCompany] = useState(meta?.company_name ?? "");
  const [name, setName] = useState(meta?.full_name ?? "");
  const [invite, setInvite] = useState(meta?.invite_token ?? "");
  const [demo, setDemo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!invite && company.trim().length < 2) { setErr("Enter your company name"); return; }
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc("bootstrap_user", { _company_name: company, _full_name: name, _invite_token: invite || undefined, _with_demo: demo });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    await supabase.rpc("log_event", { _action: "login" });
    toast.success("Workspace ready");
    qc.invalidateQueries();
  }

  return (
    <div className="grid min-h-screen place-items-center bg-surface p-4">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6">
        <div>
          <h1 className="text-lg font-semibold">Set up your workspace</h1>
          <p className="text-sm text-muted-foreground">Create a new company, or join one with an invite code.</p>
        </div>
        {err && <ErrorBanner error={err} />}
        <div className="space-y-1.5"><Label htmlFor="fn">Your name</Label><Input id="fn" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="inv">Invite code (optional)</Label><Input id="inv" value={invite} onChange={(e) => setInvite(e.target.value)} placeholder="Paste invite code to join a company" /></div>
        {!invite && (
          <>
            <div className="space-y-1.5"><Label htmlFor="co">Company name</Label><Input id="co" value={company} onChange={(e) => setCompany(e.target.value)} required /></div>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={demo} onCheckedChange={(v) => setDemo(!!v)} /> Load sample products, materials and scenarios</label>
          </>
        )}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Setting up…" : invite ? "Join company" : "Create company"}</Button>
      </form>
    </div>
  );
}
