export async function ensureNotificationPermission(input: {
  getPermission: () => Promise<boolean>
  requestPermission: () => Promise<boolean>
}): Promise<boolean> {
  if (await input.getPermission()) return true
  return input.requestPermission()
}

export interface NotificationPermissionState {
  granted: boolean
  canRequest: boolean
  optedIn: boolean
}

export function shouldInviteNotifications(seen: boolean, state: NotificationPermissionState): boolean {
  return !seen && !state.granted && state.canRequest
}

export async function activateNotificationPermission(input: {
  getState: () => Promise<NotificationPermissionState>
  requestPermission: () => Promise<boolean>
  openSettings: () => Promise<void>
  optIn: () => void
}): Promise<"enabled" | "denied" | "settings"> {
  const state = await input.getState()
  if (!state.granted && !state.canRequest) {
    await input.openSettings()
    return "settings"
  }
  if (!state.granted && !await input.requestPermission()) return "denied"
  input.optIn()
  return "enabled"
}
