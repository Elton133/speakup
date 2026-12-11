import { Stack } from "expo-router";

// Without this the group has no index route and lands nowhere. Signed-out
// people start on the welcome screen, which leads to sign up or log in.
export const unstable_settings = { initialRouteName: "welcome" };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: "fade" }} />;
}
