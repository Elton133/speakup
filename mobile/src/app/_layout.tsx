import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useFonts } from "expo-font";
import { TitanOne_400Regular } from "@expo-google-fonts/titan-one";
import { QueryClientProvider } from "@tanstack/react-query";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { queryClient } from "@/lib/query-client";
import { ToastProvider } from "@/components/toast";
import { AuthProvider, useAuth } from "@/auth/auth-context";
import { LiveProvider } from "@/live/session";
import { LiveMiniBar } from "@/components/live-mini-bar";
import { ScreenshotShare } from "@/components/screenshot-share";
import { ThemePreferenceProvider, useTheme } from "@/theme";
import { NotificationRouting } from "@/services/notification-routing";
import { InAppSounds } from "@/services/in-app-sounds";
import { NamePrompt } from "@/components/name-prompt";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  /* eslint-disable @typescript-eslint/no-require-imports -- Metro resolves
     bundled font assets through static require calls. */
  const [loaded] = useFonts({
    // Static instances cut from the variable source. Android cannot pick a
    // weight out of a variable font, so each one is registered separately and
    // AppText maps fontWeight onto the right family.
    GoogleSansFlex: require("@/assets/fonts/google-sans-flex-regular.ttf"),
    "GoogleSansFlex SemiBold": require("@/assets/fonts/google-sans-flex-semibold.ttf"),
    "GoogleSansFlex Bold": require("@/assets/fonts/google-sans-flex-bold.ttf"),
    "GoogleSansFlex ExtraBold": require("@/assets/fonts/google-sans-flex-extrabold.ttf"),
    "GoogleSansFlex Black": require("@/assets/fonts/google-sans-flex-black.ttf"),
    // The Forooms wordmark only (Titan One, Google Fonts, Open Font License).
    TitanOne: TitanOne_400Regular,
  });
  /* eslint-enable @typescript-eslint/no-require-imports */
  // The splash stays up until the stored session is known (RootNavigator
  // hides it), so launch never shows a blank screen in between.
  if (!loaded) return null;
  return (
    <ThemePreferenceProvider>
      <QueryClientProvider client={queryClient}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          {/* Above the navigator so a toast survives navigation and floats
              over whatever screen is on top. */}
          <ToastProvider>
            <AuthProvider>
              {/* Above the navigator so a live room keeps playing on every screen. */}
              <LiveProvider>
                <RootNavigator />
              </LiveProvider>
            </AuthProvider>
          </ToastProvider>
        </GestureHandlerRootView>
      </QueryClientProvider>
    </ThemePreferenceProvider>
  );
}

function RootNavigator() {
  const { scheme } = useTheme();
  const { user, ready } = useAuth();
  // Under-13 accounts live in their own world and can reach nothing else.
  const isKid = user?.ageGroup === "kids";
  // Social sign-in accounts arrive without an age; nothing else opens until
  // they give one, because the server cannot apply the age rules without it.
  const needsAge = Boolean(user?.needsAge);
  // New members set up topics, a photo, people and alerts before the feed.
  const needsOnboarding = Boolean(user?.needsOnboarding) && !isKid && !needsAge;

  // Hold the splash until the stored session has been checked: showing the
  // feed and then bouncing to the welcome screen is worse than waiting a
  // moment. Signed-out people start on the welcome screen (auth group).
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  if (!ready) return null;

  return (
    <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
      {/* Follows the resolved theme, not the OS, so a manual override keeps the
          clock and battery legible against the canvas. */}
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      {/* Tapped notifications open what they're about (signed-in, main app only). */}
      {user && !isKid && !needsAge && !needsOnboarding ? (
        <>
          <NotificationRouting />
          {/* A soft chime for messages, lives and replies while the app is open. */}
          <InAppSounds />
          {/* Once, for accounts still called "Friend": pick your own name. */}
          <NamePrompt />
        </>
      ) : null}
      <Stack screenOptions={{ headerShown: false }}>
        {/* `Stack.Protected` rather than conditionally rendering the screens:
            it actively redirects to the anchor route when a guard flips, AND it
            keeps every screen declared so their options survive. Rendering only
            the auth group instead left routes like `post-actions/[id]` resolved
            from the filesystem but undeclared — so they lost `presentation:
            "formSheet"` and pushed as plain pages. */}
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>


        {/* SpeakUp Kids. Declared before the main app so that, for a child,
            it is the first available screen every redirect falls back to. The
            group itself shows the "waiting for your grown-up" screen until a
            parent approves. */}
        <Stack.Protected guard={!!user && needsAge}>
          <Stack.Screen name="age" />
        </Stack.Protected>

        <Stack.Protected guard={isKid && !needsAge}>
          <Stack.Screen name="(kids)" />
        </Stack.Protected>

        <Stack.Protected guard={!!user && needsOnboarding}>
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        </Stack.Protected>

        <Stack.Protected guard={!!user && !isKid && !needsAge && !needsOnboarding}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="today-light"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen name="create" options={{ presentation: "card" }} />
        <Stack.Screen name="settings" options={{ presentation: "card" }} />
        <Stack.Screen name="explore" options={{ presentation: "card" }} />
        <Stack.Screen
          name="post/[id]"
          options={{
            presentation: "card",
            headerShown: false,
          }}
        />
        <Stack.Screen name="notifications" options={{ presentation: "card" }} />
        <Stack.Screen name="circles" options={{ presentation: "card" }} />
        {/* A circle or a foroom room slides up as a full-height sheet over
            where you were (swipe down or ⌄ to leave), like a Clubhouse room.
            DMs stay full pages. */}
        <Stack.Screen name="circles/[id]" options={{ presentation: "modal", gestureEnabled: true }} />
        <Stack.Screen name="forum/[id]/channel/[channelId]" options={{ presentation: "modal", gestureEnabled: true }} />
        {/* Opened from inside the circle sheet, so it comes up as a sheet on top
            rather than pushing the circle back. */}
        <Stack.Screen
          name="circles/[id]/settings"
          options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }}
        />
        <Stack.Screen
          name="forum/[id]/settings"
          options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }}
        />
        <Stack.Screen name="c/[code]" options={{ presentation: "card" }} />
        <Stack.Screen name="edit-profile" options={{ presentation: "card" }} />
        <Stack.Screen name="connections" options={{ presentation: "card" }} />
        <Stack.Screen name="rooms" options={{ presentation: "card" }} />
        <Stack.Screen name="rooms/[id]" options={{ presentation: "card" }} />
        <Stack.Screen name="rooms/requests" options={{ presentation: "card" }} />
        <Stack.Screen name="make-friends" options={{ presentation: "card" }} />
        <Stack.Screen name="search" options={{ presentation: "card" }} />
        <Stack.Screen name="speak-up/[id]" options={{ presentation: "modal" }} />
        <Stack.Screen name="topic/[id]" options={{ presentation: "card" }} />
        {/* A secondary action panel, not a full-screen task: a real
            UISheetPresentationController gives the detents, the grabber and
            the drag-to-dismiss for free, and costs nothing to run. */}
        <Stack.Screen
          name="post-actions/[id]"
          options={{
            presentation: "formSheet",
            sheetGrabberVisible: true,
            sheetAllowedDetents: [0.6, 1.0],
          }}
        />
        {/* A person at a glance; pull up for more. */}
        <Stack.Screen
          name="person/[id]"
          options={{
            presentation: "formSheet",
            sheetGrabberVisible: true,
            sheetAllowedDetents: [0.55, 1.0],
            sheetCornerRadius: 28,
          }}
        />
        <Stack.Screen
          name="notification-settings"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="saved"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="scripture/[book]/[chapter]"
          options={{ presentation: "card", headerShown: false }}
        />
        <Stack.Screen name="safety" options={{ presentation: "card" }} />
        <Stack.Screen name="blocked-members" options={{ presentation: "card" }} />
        <Stack.Screen name="muted-topics" options={{ presentation: "card" }} />
        <Stack.Screen name="account-standing" options={{ presentation: "card" }} />
        <Stack.Screen name="member/[id]" options={{ presentation: "card" }} />
        <Stack.Screen name="beyond-walls" options={{ presentation: "card" }} />
        <Stack.Screen name="outreach" options={{ presentation: "card" }} />
        <Stack.Screen name="outreach/[id]" options={{ presentation: "card" }} />
        <Stack.Screen name="forum/new" options={{ presentation: "card" }} />
        <Stack.Screen name="forum/[id]" options={{ presentation: "card" }} />
        <Stack.Screen name="channel/new" options={{ presentation: "card" }} />
        <Stack.Screen name="channel/[id]" options={{ presentation: "card" }} />
        <Stack.Screen name="creator/apply" options={{ presentation: "card" }} />
        <Stack.Screen name="question/[id]" options={{ presentation: "card" }} />
        <Stack.Screen name="invite/[code]" options={{ presentation: "modal" }} />
        {/* Swiping down minimises the room; the mini bar brings it back. */}
        <Stack.Screen name="live/[id]" options={{ presentation: "modal", gestureEnabled: true }} />
        {/* The room's chat, over the room. */}
        <Stack.Screen
          name="live/chat"
          options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.7, 1.0], sheetCornerRadius: 28 }}
        />
        </Stack.Protected>

        {/* Invite links work signed in or out. Listed last on purpose: when a
            guard flips, the app falls back to the first screen it may show,
            and this one only redirects Home, which can loop to a black screen
            for an account that still owes its age. */}
        <Stack.Screen name="join/[handle]" options={{ animation: "none" }} />

        {/* Outside both guards on purpose. A reset link arrives from an email
            and has to work whatever state the app is in — including when
            someone else is still signed in on the device, which is exactly the
            case a person resetting a password is trying to fix.

            It must stay LAST. When a guarded route is unavailable, the router
            falls back to the first screen that is — declared first, this
            screen was that fallback, so every launch opened on "That link is
            incomplete" instead of the welcome screen or the feed. */}
        <Stack.Screen name="reset-password" />
      </Stack>
      {user && !isKid && !needsAge && !needsOnboarding ? <LiveMiniBar /> : null}
      {/* Offers to share a screenshot of the app; signed-in only. */}
      {user && !isKid && !needsAge ? <ScreenshotShare /> : null}
    </ThemeProvider>
  );
}
