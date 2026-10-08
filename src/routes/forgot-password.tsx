import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthFrame } from "@/components/auth-frame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner } from "@/components/kit";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset your password — AndaFlow" },
      { name: "description", content: "Request a password reset link for your AndaFlow account." },
      { property: "og:title", content: "Reset your password — AndaFlow" },
      { property: "og:description", content: "Request a password reset link for your AndaFlow account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }],
  }),
  component: Forgot,
});

function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) { setErr("Enter a valid email address"); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    if (error) setErr(error.message); else setSent(true);
  }
  return (
    <AuthFrame title="Forgot password" subtitle="We'll email you a link to set a new password."
      footer={<Link to="/login" className="font-medium text-primary hover:underline">Back to sign in</Link>}>
      {err && <ErrorBanner error={err} />}
      {sent ? <p className="text-sm">If an account exists for <b>{email}</b>, a reset link is on its way.</p> : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <Button type="submit" className="w-full">Send reset link</Button>
        </form>
      )}
    </AuthFrame>
  );
}
