import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Role } from "@/lib/permissions";
import { can as canBase, type Capability } from "@/lib/permissions";
import { scenariosQ, type Scenario, type Tables } from "@/lib/data";
import { setFormat } from "@/lib/format";

interface Workspace {
  userId: string;
  email: string;
  profile: Tables<"profiles">;
  company: Tables<"companies">;
  role: Role;
  scenarios: Scenario[];
  scenarioId: string;
  scenario: Scenario | undefined;
  setScenarioId: (id: string) => void;
  can: (cap: Capability, ownerId?: string | null) => boolean;
  refresh: () => void;
}

const Ctx = createContext<Workspace | null>(null);
export function useWorkspace() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspace outside provider");
  return v;
}

export const meQ = {
  queryKey: ["me"],
  queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw new Error("Not signed in");
    const [{ data: profile }, { data: role }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", u.user.id).maybeSingle(),
    ]);
    let company: Tables<"companies"> | null = null;
    if (profile) {
      const { data } = await supabase.from("companies").select("*").eq("id", profile.company_id).maybeSingle();
      company = data;
    }
    return { user: u.user, profile, role: (role?.role ?? null) as Role | null, company };
  },
};

export function WorkspaceProvider({ me, children }: { me: { user: { id: string; email?: string }; profile: Tables<"profiles">; role: Role; company: Tables<"companies"> }; children: ReactNode }) {
  const qc = useQueryClient();
  const scenarios = useQuery(scenariosQ);
  const [scenarioId, setScenarioIdState] = useState("");
  useEffect(() => {
    setFormat(me.company.number_format, me.company.currency);
  }, [me.company.number_format, me.company.currency]);
  useEffect(() => {
    const list = scenarios.data ?? [];
    if (!list.length) return;
    if (scenarioId && list.some((s) => s.id === scenarioId)) return;
    const saved = localStorage.getItem("af:scenario");
    const pick = list.find((s) => s.id === saved) ?? list.find((s) => s.version_type === "Budget") ?? list[0];
    setScenarioIdState(pick.id);
  }, [scenarios.data, scenarioId]);
  const setScenarioId = (id: string) => {
    localStorage.setItem("af:scenario", id);
    setScenarioIdState(id);
  };
  const list = scenarios.data ?? [];
  const value: Workspace = {
    userId: me.user.id,
    email: me.user.email ?? "",
    profile: me.profile,
    company: me.company,
    role: me.role,
    scenarios: list,
    scenarioId,
    scenario: list.find((s) => s.id === scenarioId),
    setScenarioId,
    can: (cap, ownerId) => canBase(me.role, cap, { ownerId, userId: me.user.id }),
    refresh: () => qc.invalidateQueries(),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
