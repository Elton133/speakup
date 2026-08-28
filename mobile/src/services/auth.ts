import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase";

WebBrowser.maybeCompleteAuthSession();

const NATIVE_AUTH_CALLBACK = "speakup://auth/callback";

function getAuthCallbackUrl() {
  // The native callback must not depend on the Metro/Expo Go host. The web
  // build still receives its normal origin-based URL.
  return Platform.OS === "web" ? Linking.createURL("auth/callback") : NATIVE_AUTH_CALLBACK;
}

export async function signInWithGoogle() {
  const redirectTo = getAuthCallbackUrl();
  const { data: current } = await supabase.auth.getUser();
  const request = {
    provider: "google" as const,
    options: { redirectTo, skipBrowserRedirect: true },
  };
  const { data, error } = current.user?.is_anonymous
    ? await supabase.auth.linkIdentity(request)
    : await supabase.auth.signInWithOAuth(request);
  if (error || !data.url) throw error || new Error("Google sign-in could not start.");
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") throw new Error("Google sign-in was cancelled.");
  const callback = new URL(result.url);
  const providerError = callback.searchParams.get("error_description");
  if (providerError) throw new Error(providerError);
  const code = callback.searchParams.get("code");
  if (!code) throw new Error("Google did not return an authorization code.");
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
}
