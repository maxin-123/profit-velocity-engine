import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Panel } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MONTHS } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — AndaFlow" }, { name: "description", content: "Company profile, currency, fiscal year and password." }, { property: "og:title", content: "Settings — AndaFlow" }, { property: "og:description", content: "Company profile, currency, fiscal year and password." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Settings,
});

const CURRENCIES = ["USD", "EUR", "GBP", "SAR", "AED", "CNY", "JPY"];
const LOCALES = [{ v: "en-US", l: "1,234.56 (US)" }, { v: "de-DE", l: "1.234,56 (DE)" }, { v: "fr-FR", l: "1 234,56 (FR)" }, { v: "en-GB", l: "1,234.56 (UK)" }];

function Settings() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const isAdmin = ws.can("manage");
  const [c, setC] = useState({ name: ws.company.name, industry: ws.company.industry ?? "", currency: ws.company.currency, fiscal_year_start: ws.company.fiscal_year_start, number_format: ws.company.number_format });
  const [name, setName] = useState(ws.profile.full_name ?? "");
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });

  async function saveCompany(e: React.FormEvent) {
    e.preventDefault();
    if (c.name.trim().length < 2) return toast.error("Company name is required");
    const { error } = await supabase.from("companies").update({ ...c, name: c.name.trim() }).eq("id", ws.company.id);
    if (error) return toast.error(error.message);
    toast.success("Company settings saved"); qc.invalidateQueries({ queryKey: ["me"] });
  }
  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("profiles").update({ full_name: name.trim() }).eq("id", ws.userId);
    if (error) return toast.error(error.message);
    toast.success("Profile saved"); qc.invalidateQueries({ queryKey: ["me"] });
  }
  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.next.length < 8) return toast.error("Use at least 8 characters");
    if (pw.next !== pw.confirm) return toast.error("Passwords don't match");
    const { error: authErr } = await supabase.auth.signInWithPassword({ email: ws.email, password: pw.current });
    if (authErr) return toast.error("Current password is incorrect");
    const { error } = await supabase.auth.updateUser({ password: pw.next });
    if (error) return toast.error(error.message);
    toast.success("Password changed"); setPw({ current: "", next: "", confirm: "" });
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" />
      <div className="space-y-4">
        <Panel title="Company profile">
          <form onSubmit={saveCompany} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="cn">Company name</Label><Input id="cn" disabled={!isAdmin} value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="ci">Industry</Label><Input id="ci" disabled={!isAdmin} value={c.industry} onChange={(e) => setC({ ...c, industry: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Reporting currency</Label>
              <Select disabled={!isAdmin} value={c.currency} onValueChange={(v) => setC({ ...c, currency: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CURRENCIES.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1.5"><Label>Fiscal year starts</Label>
              <Select disabled={!isAdmin} value={String(c.fiscal_year_start)} onValueChange={(v) => setC({ ...c, fiscal_year_start: Number(v) })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1.5"><Label>Number format</Label>
              <Select disabled={!isAdmin} value={c.number_format} onValueChange={(v) => setC({ ...c, number_format: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{LOCALES.map((x) => <SelectItem key={x.v} value={x.v}>{x.l}</SelectItem>)}</SelectContent></Select></div>
            {isAdmin ? <div className="flex items-end"><Button type="submit">Save company</Button></div> : <p className="text-xs text-muted-foreground sm:col-span-2">Only Admins can change company settings.</p>}
          </form>
        </Panel>
        <Panel title="Your profile">
          <form onSubmit={saveProfile} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5"><Label htmlFor="pn">Full name</Label><Input id="pn" value={name} onChange={(e) => setName(e.target.value)} className="w-64" /></div>
            <Button type="submit" variant="outline">Save</Button>
          </form>
        </Panel>
        <Panel title="Change password">
          <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5"><Label htmlFor="pc">Current</Label><Input id="pc" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="pnw">New</Label><Input id="pnw" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="pcf">Confirm</Label><Input id="pcf" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></div>
            <div><Button type="submit">Update password</Button></div>
          </form>
        </Panel>
      </div>
    </div>
  );
}
