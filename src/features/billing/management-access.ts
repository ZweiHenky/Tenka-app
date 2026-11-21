import type { ManagementAccess } from "@/domain/interfaces/league"

export type ManagementSurface = "MANAGE" | "READ_ONLY" | "PAYWALL"

export function managementSurface(access?: ManagementAccess): ManagementSurface {
  if (access === "READ_ONLY") return "READ_ONLY"
  if (access === "BLOCKED") return "PAYWALL"
  return "MANAGE"
}
