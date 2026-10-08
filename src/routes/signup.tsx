import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthFrame } from "@/components/auth-frame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorBanner } from "@/components/kit";

export const Route = createFileRoute("/signup")({
  validateSearch: (s: Record<string, unknown>): { invite?: string } => (typeof s.invite === "string" ? { invite: s.invite } : {}),
  head: () => ({
    meta: [
      { title: "Create your company — AndaFlow" },
      { name: "description", content: "Start an AndaFlow workspace for your manufacturing finance team, or join with an invite." },
      { property: "og:title", content: "Create your company — AndaFlow" },
      { property: "og:description", content: "Start an AndaFlow workspace for your manufacturing finance team, or join with an invite." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }],
  }),
  component: Signup,
});

const schema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(100),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});

function Signup() {
  const search = Route.useSearch();
  const [mode, setMode] = useState<"create" | "join">(search.invite ? "join" : "create");
  const [f, setF] = useState({ fullName: "", email: "", password: "", company: "", invite: search.invite ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = schema.safeParse(f);
    const errs: Record<string, string> = {};
    if (!r.success) r.error.issues.forEach((i) => (errs[String(i.path[0])] = i.message));
    if (mode === "create" && f.company.trim().length < 2) errs.company = "Enter your company name";
    if (mode === "join" && f.invite.trim().length < 8) errs.invite = "Paste the invite code you received";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setErr(null);
    const { data, error } = await supabase.auth.signUp({
      email: f.email, password: f.password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { full_name: f.fullName, company_name: mode === "create" ? f.company : "", invite_token: mode === "join" ? f.invite : "" },
      },
    });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    if (data.session) window.location.assign("/dashboard");
    else setDone(true);
  }

  const field = (k: keyof typeof f, label: string, type = "text", auto?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} type={type} autoComplete={auto} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `${k}-err` : undefined} />
      {errors[k] && <p id={`${k}-err`} className="text-xs text-negative">{errors[k]}</p>}
    </div>
  );

  if (done) {
    return (
      <AuthFrame title="Check your email" subtitle={`We sent a confirmation link to ${f.email}. Confirm it, then sign in to finish setting up.`}>
        <Button asChild className="w-full"><Link to="/login">Go to sign in</Link></Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Get started" subtitle="Create a new company as its first Admin, or join an existing one."
      footer={<>Already have an account? <Link to="/login" className="font-medium text-primary hover:underline">Sign in</Link></>}>
      {err && <ErrorBanner error={err} />}
      <Tabs value={mode} onValueChange={(v) => setMode(v as "create" | "join")} className="mb-4">
        <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="create">New company</TabsTrigger><TabsTrigger value="join">Join with invite</TabsTrigger></TabsList>
      </Tabs>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode === "create" ? field("company", "Company name", "text", "organization") : field("invite", "Invite code")}
        {field("fullName", "Full name", "text", "name")}
        {field("email", "Work email", "email", "email")}
        {field("password", "Password", "password", "new-password")}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Creating…" : "Create account"}</Button>
      </form>
    </AuthFrame>
  );
}
