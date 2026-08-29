import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from "expo-router";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useFonts } from "expo-font";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { GoogleSignInBanner } from "@/components/google-signin-banner";
import { Onboarding, useOnboarded } from "@/components/onboarding";
import { ThemePreferenceProvider, useTheme } from "@/theme";

SplashScreen.preventAutoHideAsync();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export default function RootLayout() {
  const [loaded] = useFonts({
    // Metro resolves bundled font assets through static require calls.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Flexing: require("@/assets/fonts/flexing-regular.ttf"),
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    "Flexing-Bold": require("@/assets/fonts/flexing-bold.ttf"),
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    GoogleSansFlex: require("@/assets/fonts/google-sans-flex.ttf"),
  });
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const postId = response.notification.request.content.data?.postId;
      if (typeof postId === "string")
        router.push({ pathname: "/post/[id]", params: { id: postId } });
      else router.push("/notices");
    });
    return () => subscription.remove();
  }, []);
  if (!loaded) return null;
  return (
    <ThemePreferenceProvider>
      <QueryClientProvider client={queryClient}>
        <RootNavigator />
      </QueryClientProvider>
    </ThemePreferenceProvider>
  );
}

function RootNavigator() {
  const { colors: c, scheme } = useTheme();
  const { onboarded, complete } = useOnboarded();

  // null = the stored flag has not been read yet; render nothing so the splash
  // stays up rather than flashing the app and then the intro.
  if (onboarded === null) return null;
  if (!onboarded) return <Onboarding onDone={complete} />;

  return (
    <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
      {/* Follows the resolved theme, not the OS, so a manual override keeps the
          clock and battery legible against the canvas. */}
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="today-light"
          options={{
            headerShown: true,
            title: "Today’s Light",
            headerBackTitle: "Home",
            headerShadowVisible: false,
            headerStyle: { backgroundColor: c.canvas },
            headerTintColor: c.ink,
          }}
        />
        <Stack.Screen
          name="search"
          options={{
            headerShown: true,
            title: "Search",
            headerBackTitle: "Explore",
            headerShadowVisible: false,
            headerStyle: { backgroundColor: c.canvas },
            headerTintColor: c.ink,
          }}
        />
        <Stack.Screen
          name="post/[id]"
          options={{
            presentation: "card",
            headerShown: true,
            title: "Conversation",
            headerBackTitle: "Back",
            headerShadowVisible: false,
            headerStyle: { backgroundColor: c.canvas },
            headerTintColor: c.ink,
          }}
        />
        <Stack.Screen
          name="notification-settings"
          options={{
            headerShown: true,
            title: "Notifications",
            headerBackTitle: "You",
            headerShadowVisible: false,
            headerStyle: { backgroundColor: c.canvas },
            headerTintColor: c.ink,
          }}
        />
        <Stack.Screen
          name="saved"
          options={{
            headerShown: true,
            title: "Saved thoughts",
            headerBackTitle: "You",
            headerShadowVisible: false,
            headerStyle: { backgroundColor: c.canvas },
            headerTintColor: c.ink,
          }}
        />
        <Stack.Screen
          name="scripture/[book]/[chapter]"
          options={{
            presentation: "card",
            headerShown: false,
            title: "Scripture",
            headerBackTitle: "Back",
            headerShadowVisible: false,
            headerStyle: { backgroundColor: c.canvas },
            headerTintColor: c.ink,
          }}
        />
        <Stack.Screen name="safety" options={{ presentation: "card" }} />
        <Stack.Screen name="blocked-members" options={{ presentation: "card" }} />
        <Stack.Screen name="muted-topics" options={{ presentation: "card" }} />
        <Stack.Screen name="account-standing" options={{ presentation: "card" }} />
        <Stack.Screen name="member/[id]" options={{ presentation: "card" }} />
        <Stack.Screen name="discovery" options={{ presentation: "card" }} />
        <Stack.Screen name="beyond-walls" options={{ presentation: "card" }} />
        <Stack.Screen name="outreach" options={{ presentation: "card" }} />
        <Stack.Screen name="outreach/[id]" options={{ presentation: "card" }} />
      </Stack>
      <GoogleSignInBanner />
    </ThemeProvider>
  );
}
