// Mirrors the server-side RLS rules for UI gating. The database is the source of truth.
export type Role = "admin" | "analyst" | "viewer";

export const CAPABILITIES = [
  { key: "view", label: "View all data" },
  { key: "edit", label: "Create/edit scenarios, drivers, products, materials" },
  { key: "lock", label: "Lock/unlock scenarios" },
  { key: "delete", label: "Delete scenarios/data" },
  { key: "manage", label: "Manage users, roles, settings" },
  { key: "audit", label: "View audit log" },
  { key: "export", label: "Export" },
] as const;
export type Capability = (typeof CAPABILITIES)[number]["key"];

const MATRIX: Record<Role, Record<Capability, boolean | "own">> = {
  admin: { view: true, edit: true, lock: true, delete: true, manage: true, audit: true, export: true },
  analyst: { view: true, edit: true, lock: "own", delete: false, manage: false, audit: false, export: true },
  viewer: { view: true, edit: false, lock: false, delete: false, manage: false, audit: false, export: true },
};

export function permission(role: Role | null | undefined, cap: Capability) {
  return role ? MATRIX[role][cap] : false;
}

export function can(role: Role | null | undefined, cap: Capability, ctx?: { ownerId?: string | null; userId?: string | null }) {
  const p = permission(role, cap);
  if (p === "own") return !!ctx && !!ctx.userId && ctx.ownerId === ctx.userId;
  return p === true;
}
