import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { AuthFrame } from "@/components/auth-frame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner } from "@/components/kit";
import { ensureDemoCompany, DEMO_PASSWORD, DEMO_USERS } from "@/lib/demo.functions";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — AndaFlow" },
      { name: "description", content: "Sign in to AndaFlow to plan scenarios and optimise profit velocity." },
      { property: "og:title", content: "Sign in — AndaFlow" },
      { property: "og:description", content: "Sign in to AndaFlow to plan scenarios and optimise profit velocity." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }],
  }),
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const ensureDemo = useServerFn(ensureDemoCompany);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function signIn(e: string, p: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: e, password: p });
    if (error) throw error;
    await supabase.rpc("log_event", { _action: "login" });
    navigate({ to: "/dashboard" });
  }

  async function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!email.includes("@")) { setErr("Enter a valid email address"); return; }
    if (!password) { setErr("Enter your password"); return; }
    setBusy("form"); setErr(null);
    try { await signIn(email, password); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  }

  async function demo(role: string) {
    setBusy(role); setErr(null);
    try {
      await ensureDemo();
      await signIn(DEMO_USERS.find((u) => u.role === role)!.email, DEMO_PASSWORD);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  }

  return (
    <AuthFrame title="Sign in" subtitle="Welcome back to your planning workspace."
      footer={<>New here? <Link to="/signup" className="font-medium text-primary hover:underline">Create a company</Link></>}>
      {err && <ErrorBanner error={err} />}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5"><Label htmlFor="email">Work email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between"><Label htmlFor="pw">Password</Label><Link to="/forgot-password" className="text-xs text-primary hover:underline">Forgot password?</Link></div>
          <Input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={!!busy}>{busy === "form" ? "Signing in…" : "Sign in"}</Button>
      </form>
      <div className="mt-8 rounded-lg border bg-surface p-4">
        <div className="text-xs font-semibold">Explore the demo company</div>
        <p className="mt-1 text-xs text-muted-foreground">Sign in as one of three demo roles to see how permissions differ.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {DEMO_USERS.map((u) => (
            <Button key={u.role} variant="outline" size="sm" className="capitalize" disabled={!!busy} onClick={() => demo(u.role)}>
              {busy === u.role ? "…" : u.role}
            </Button>
          ))}
        </div>
      </div>
    </AuthFrame>
  );
}
