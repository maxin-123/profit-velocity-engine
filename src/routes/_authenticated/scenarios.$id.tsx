import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/components/workspace";
import { useModel } from "@/lib/data";
import { PageHeader, Kpi, LoadingBlock, Panel, GridTable, Th, Td, EmptyState, KPI_DEFS } from "@/components/kit";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { money, num } from "@/lib/format";
import { variance } from "@/lib/engine";
import { AuditDiff } from "@/components/audit-diff";

export const Route = createFileRoute("/_authenticated/scenarios/$id")({
  head: () => ({ meta: [{ title: "Scenario — AndaFlow" }, { name: "description", content: "Scenario detail and audit trail." }, { property: "og:title", content: "Scenario — AndaFlow" }, { property: "og:description", content: "Scenario detail and audit trail." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: ScenarioDetail,
});

function ScenarioDetail() {
  const { id } = Route.useParams();
  const ws = useWorkspace();
  const s = ws.scenarios.find((x) => x.id === id);
  const m = useModel(s ? id : undefined);
  const base = useModel(s?.base_scenario_id ?? (s ? id : undefined));
  const audit = useQuery({
    queryKey: ["audit", "scenario", id],
    enabled: ws.can("audit"),
    queryFn: async () => {
      const driverIds = m.drivers.map((d) => d.id);
      const { data, error } = await supabase.from("audit_logs").select("*")
        .or([`entity_id.eq.${id}`, ...(driverIds.length ? [`entity_id.in.(${driverIds.join(",")})`] : [])].join(","))
        .order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data;
    },
  });
  if (!ws.scenarios.length) return <LoadingBlock />;
  if (!s) return <EmptyState title="Scenario not found" description="It may have been deleted, or it belongs to another company." action={<Button asChild><Link to="/scenarios">Back to scenarios</Link></Button>} />;
  const r = m.result, b = base.result;
  const d = (a: number, c: number) => (s.base_scenario_id ? variance(a, c).pct : null);

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2"><Link to="/scenarios"><ArrowLeft className="size-4" />Scenarios</Link></Button>
      <PageHeader title={s.name} description={s.description ?? undefined}
        actions={<><Badge variant="outline">{s.version_type}</Badge>{s.is_locked && <Badge className="gap-1 bg-warning-soft text-warning"><Lock className="size-3" />Locked</Badge>}
          <Button size="sm" onClick={() => ws.setScenarioId(s.id)} disabled={ws.scenarioId === s.id}>{ws.scenarioId === s.id ? "Active" : "Make active"}</Button></>} />
      <Tabs defaultValue="overview">
        <TabsList><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="audit">Audit trail</TabsTrigger></TabsList>
        <TabsContent value="overview" className="mt-4">
          {!r || !b ? <LoadingBlock /> : <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Kpi label="Revenue" value={money(r.totals.revenue, true)} delta={d(r.totals.revenue, b.totals.revenue)} hint={KPI_DEFS.REV} />
              <Kpi label="Throughput" value={money(r.totals.throughput, true)} delta={d(r.totals.throughput, b.totals.throughput)} hint={KPI_DEFS.T} />
              <Kpi label="Operating profit" value={money(r.totals.profit, true)} delta={d(r.totals.profit, b.totals.profit)} hint={KPI_DEFS.PROFIT} />
              <Kpi label="Velocity score" value={num(r.totals.velocityScore)} delta={d(r.totals.velocityScore, b.totals.velocityScore)} hint={KPI_DEFS.SCORE} />
            </div>
            <Panel title="Base case" className="mt-4"><p className="text-sm text-muted-foreground">{s.base_scenario_id ? `Built from ${ws.scenarios.find((x) => x.id === s.base_scenario_id)?.name ?? "a deleted scenario"}.` : "This is a root scenario."}</p></Panel>
          </>}
        </TabsContent>
        <TabsContent value="audit" className="mt-4">
          {!ws.can("audit") ? <EmptyState title="Admins only" description="The audit trail is visible to Admin users." /> :
            audit.isLoading ? <LoadingBlock rows={3} /> : !audit.data?.length ? <EmptyState title="No changes recorded" /> : (
              <GridTable>
                <thead><tr><Th>When</Th><Th>Entity</Th><Th>Action</Th><Th>Change</Th></tr></thead>
                <tbody>{audit.data.map((a) => (
                  <tr key={a.id}><Td className="whitespace-nowrap text-muted-foreground">{new Date(a.created_at).toLocaleString()}</Td><Td>{a.entity}</Td><Td><Badge variant="outline">{a.action}</Badge></Td>
                    <Td><AuditDiff before={a.before} after={a.after} compact /></Td></tr>))}</tbody>
              </GridTable>)}
        </TabsContent>
      </Tabs>
    </div>
  );
}
