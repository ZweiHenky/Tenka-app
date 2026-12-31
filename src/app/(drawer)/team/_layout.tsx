import { Stack } from "expo-router"
import { AuthGate } from "@/shared/components/AuthGate"

export const unstable_settings = {
  initialRouteName: "index",
}

export default function TeamLayout() {
  return (
    <AuthGate><Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="team-form" />
      <Stack.Screen name="player-form" />
      <Stack.Screen name="[id]" />
    </Stack></AuthGate>
  )
}
