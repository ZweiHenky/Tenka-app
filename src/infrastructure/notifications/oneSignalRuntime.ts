import { LogLevel, OneSignal } from "react-native-onesignal"
import { env } from "@/infrastructure/config/env"
import Constants, { ExecutionEnvironment } from "expo-constants"
import { Platform } from "react-native"

let initialized = false

export function initializeOneSignal(): boolean {
  if (Platform.OS === "web" || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false
  if (initialized) return true
  if (!env.ONESIGNAL_APP_ID) return false

  OneSignal.Debug.setLogLevel(LogLevel.Warn)
  OneSignal.initialize(env.ONESIGNAL_APP_ID)
  initialized = true
  return true
}
