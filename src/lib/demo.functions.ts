import { createServerFn } from "@tanstack/react-start";

export const DEMO_PASSWORD = "Demo#2026!";
export const DEMO_USERS = [
  { email: "admin@demo.andaflow.app", role: "admin" as const, name: "Dana Admin" },
  { email: "analyst@demo.andaflow.app", role: "analyst" as const, name: "Alex Analyst" },
  { email: "viewer@demo.andaflow.app", role: "viewer" as const, name: "Val Viewer" },
];

// Idempotently provisions the shared demo company and its three demo accounts.
// Only ever creates these fixed demo accounts; returns no private data.
export const ensureDemoCompany = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: existing } = await supabaseAdmin
    .from("profiles").select("id").eq("email", DEMO_USERS[0].email).maybeSingle();
  if (existing) return { ok: true };

  const { data: company, error: cErr } = await supabaseAdmin
    .from("companies").insert({ name: "Northwind Manufacturing (Demo)", industry: "Industrial components" })
    .select("id").single();
  if (cErr || !company) { console.error("demo company", cErr); throw new Error("Could not create demo company"); }

  let adminId = "";
  for (const u of DEMO_USERS) {
    let userId: string | undefined;
    const created = await supabaseAdmin.auth.admin.createUser({
      email: u.email, password: DEMO_PASSWORD, email_confirm: true, user_metadata: { full_name: u.name },
    });
    userId = created.data.user?.id;
    if (!userId) {
      const list = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      userId = list.data.users.find((x) => x.email === u.email)?.id;
    }
    if (!userId) throw new Error("Could not create demo user");
    await supabaseAdmin.from("profiles").upsert({ id: userId, company_id: company.id, full_name: u.name, email: u.email });
    await supabaseAdmin.from("user_roles").upsert({ user_id: userId, company_id: company.id, role: u.role }, { onConflict: "user_id" });
    if (u.role === "admin") adminId = userId;
  }
  const { error } = await supabaseAdmin.rpc("seed_company_data", { _company: company.id, _user: adminId });
  if (error) throw new Error("Could not seed demo data");
  return { ok: true };
});
