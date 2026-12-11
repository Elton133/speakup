import { Stack } from "expo-router";
import { useAuth } from "@/auth/auth-context";
import { KidsWaiting } from "@/components/kids/waiting";
import { kids } from "@/components/kids/kids-theme";

// The group has no index route: kids land on "play", their home.
export const unstable_settings = { initialRouteName: "play" };

/**
 * SpeakUp Kids. The root navigator only shows this group to accounts whose
 * ageGroup is "kids", and shows them nothing else — no tabs, search, posting
 * or messages. Until a grown-up approves, the whole group is the waiting
 * screen: there is no route a child can reach around it.
 */
export default function KidsLayout() {
  const { user } = useAuth();
  if (!user?.parentApproved) return <KidsWaiting />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: kids.bg },
        animation: "slide_from_bottom",
        // No swipe-to-dismiss surprises mid-quiz; the big close button is there.
        gestureEnabled: false,
      }}
    >
      <Stack.Screen name="play" options={{ animation: "fade" }} />
      <Stack.Screen name="infographic/[id]" />
      <Stack.Screen name="story/[id]" />
      <Stack.Screen name="quiz/[id]" />
      <Stack.Screen name="grown-ups" options={{ presentation: "modal", gestureEnabled: true, animation: "default" }} />
    </Stack>
  );
}
