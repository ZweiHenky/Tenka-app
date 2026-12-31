import { Redirect } from "expo-router"

// Old app links must no longer open the retired SMS flow.
export default function RetiredPhoneScreen() {
  return <Redirect href="/(drawer)/account" />
}
