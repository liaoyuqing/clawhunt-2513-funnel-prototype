import type { Lead, Role } from "./types";

/** 原型演示的“当前业务员”身份；业务员角色只能看本人数据。 */
export const SELF_OWNER = "张岚";

export function scopeByRole(leads: Lead[], role: Role): Lead[] {
  return role === "salesperson" ? leads.filter((lead) => lead.owner === SELF_OWNER) : leads;
}

export function roleLabel(role: Role): string {
  return role === "salesperson" ? "业务员（本人）" : "主管（团队）";
}

export function visibleOwners(leads: Lead[], role: Role): string[] {
  const names = new Set(leads.map((lead) => lead.owner));
  if (role === "salesperson") return [SELF_OWNER];
  return [...names].sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
}
