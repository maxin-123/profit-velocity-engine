import type { ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { settingsQ } from "@/lib/project";
import {
  LayoutDashboard, GitBranch, Gauge, FileSpreadsheet, SlidersHorizontal, Boxes, BarChart3, Users, ScrollText, Settings, LogOut, Lock, Contact, Factory, Wrench, Moon, Sun,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger,
} from "@/components/ui/sidebar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/components/workspace";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/scenarios", label: "Scenarios", icon: GitBranch },
  { to: "/profit-velocity", label: "Profit Velocity", icon: Gauge },
  { to: "/financials", label: "Financial Statements", icon: FileSpreadsheet },
  { to: "/finance-drivers", label: "Finance Drivers", icon: SlidersHorizontal },
  { to: "/drivers", label: "Drivers & Assumptions", icon: SlidersHorizontal },
  { to: "/setup", label: "Project Setup", icon: Wrench },
  { to: "/products", label: "Products & Materials", icon: Boxes },
  { to: "/production", label: "Production", icon: Factory },
  { to: "/customers", label: "Customers & Sales", icon: Contact },
  { to: "/charts", label: "Charts", icon: BarChart3 },
  { to: "/reports", label: "Reports & Analytics", icon: BarChart3 },
] as const;
const ADMIN = [
  { to: "/admin/users", label: "User Management", icon: Users },
  { to: "/admin/audit", label: "Audit Log", icon: ScrollText },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isActive = (to: string) => pathname === to || pathname.startsWith(to + "/");

  async function signOut() {
    await supabase.rpc("log_event", { _action: "logout" });
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader className="border-b border-sidebar-border">
          <div className="flex items-center gap-2 px-1 py-1.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-md bg-sidebar-primary text-sm font-bold text-sidebar-primary-foreground">A</div>
            <div className="min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
              <div className="truncate text-sm font-semibold text-sidebar-accent-foreground">AndaFlow</div>
              <div className="truncate text-[11px] text-sidebar-foreground/70">Profit Velocity Intelligence</div>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              {NAV.map((n) => (
                <SidebarMenuItem key={n.to}>
                  <SidebarMenuButton asChild isActive={isActive(n.to)} tooltip={n.label}>
                    <Link to={n.to}><n.icon /><span>{n.label}</span></Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
          {ws.role === "admin" && (
            <SidebarGroup>
              <SidebarGroupLabel>Admin</SidebarGroupLabel>
              <SidebarMenu>
                {ADMIN.map((n) => (
                  <SidebarMenuItem key={n.to}>
                    <SidebarMenuButton asChild isActive={isActive(n.to)} tooltip={n.label}>
                      <Link to={n.to}><n.icon /><span>{n.label}</span></Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          )}
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isActive("/settings")} tooltip="Settings">
                  <Link to="/settings"><Settings /><span>Settings</span></Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="border-t border-sidebar-border">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={signOut} tooltip="Sign out"><LogOut /><span>Sign out</span></SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-card/95 px-4 backdrop-blur">
          <SidebarTrigger aria-label="Toggle navigation" />
          <div className="hidden truncate text-sm font-semibold sm:block">{ws.company.name}</div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <label htmlFor="scenario-select" className="sr-only">Scenario</label>
            <Select value={ws.scenarioId} onValueChange={ws.setScenarioId}>
              <SelectTrigger id="scenario-select" className="h-8 w-[200px] text-xs sm:w-[260px]" aria-label="Active scenario">
                <SelectValue placeholder="Select scenario" />
              </SelectTrigger>
              <SelectContent>
                {ws.scenarios.map((s) => (
                  <SelectItem key={s.id} value={s.id} className="text-xs">
                    <span className="flex items-center gap-2">{s.is_locked && <Lock className="size-3" />}{s.name}<span className="text-muted-foreground">· {s.version_type}</span></span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button aria-label="User menu" className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {(ws.profile.full_name || ws.email).slice(0, 2).toUpperCase()}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="truncate text-sm">{ws.profile.full_name || ws.email}</div>
                  <div className="truncate text-xs font-normal text-muted-foreground">{ws.email}</div>
                  <Badge variant="secondary" className="mt-1 capitalize">{ws.role}</Badge>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link to="/settings">Settings</Link></DropdownMenuItem>
                <DropdownMenuItem onClick={signOut}>Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto grid w-full min-w-0 grid-cols-[minmax(0,1fr)] content-start max-w-[1600px] flex-1 p-4 md:p-6"><SetupPrompt />{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function SetupPrompt() {
  const s = useQuery(settingsQ);
  const path = useRouterState({ select: (r) => r.location.pathname });
  if (s.isLoading || s.data?.setup_completed || path === "/setup") return null;
  return (
    <div className="mb-4 flex items-center gap-3 rounded-lg border border-primary/40 bg-accent px-4 py-3 text-sm">
      <Wrench className="size-4 text-primary" />Finish the first-run Project Setup (review frequency, horizon and historic months) before entering data.
      <Link to="/setup" className="ml-auto font-medium text-primary hover:underline">Open setup</Link>
    </div>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { const d = localStorage.getItem("theme") === "dark"; setDark(d); document.documentElement.classList.toggle("dark", d); }, []);
  const flip = () => { const d = !dark; setDark(d); document.documentElement.classList.toggle("dark", d); localStorage.setItem("theme", d ? "dark" : "light"); };
  return (
    <button aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={flip} className="grid size-8 place-items-center rounded-md border hover:bg-accent">
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}
