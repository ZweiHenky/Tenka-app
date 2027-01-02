export const billingKeys = {
  all: ["billing"] as const,
  states: () => [...billingKeys.all, "me"] as const,
  state: (userId: string) => [...billingKeys.states(), userId] as const,
  operationalControl: (userId: string) => [...billingKeys.all, "admin", "operational-control", userId] as const,
}
