/**
 * Provider sign-in, isolated so the screens never import a native module
 * directly.
 *
 * Both native SDKs need a development build. Until the client ids are set the
 * buttons stay hidden rather than failing on tap, so the email flow is usable
 * today and OAuth lights up when the credentials land.
 */

import { api } from "@/lib/api-client";

/** `authorizationCode` is Apple's one-time code; the server keeps a revocable token from it. */
export type ProviderResult = { idToken: string; displayName?: string; authorizationCode?: string };

export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "";

export function isGoogleConfigured() {
  return Boolean(GOOGLE_WEB_CLIENT_ID);
}

export async function isAppleAvailable(): Promise<boolean> {
  if (process.env.EXPO_OS !== "ios") return false;
  try {
    const AppleAuthentication = await import("expo-apple-authentication");
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    // Module not installed yet — treat as unavailable rather than crashing.
    return false;
  }
}

let serverProviders: Promise<{ apple: boolean; google: boolean }> | null = null;

/**
 * Sign in with Apple is offered only when the device supports it AND the
 * server can revoke it on account deletion (an App Store rule) — the server
 * says so at GET /auth/providers. A failed check is retried next time.
 */
export async function isAppleSignInReady(): Promise<boolean> {
  if (!(await isAppleAvailable())) return false;
  serverProviders ??= api<{ apple: boolean; google: boolean }>("/auth/providers", { skipAuth: true }).catch((e) => {
    serverProviders = null;
    throw e;
  });
  try {
    return Boolean((await serverProviders).apple);
  } catch {
    return false;
  }
}

/** Resolves `null` when the user cancels. */
export async function googleSignIn(): Promise<ProviderResult | null> {
  const { GoogleSignin, statusCodes } = await import("@react-native-google-signin/google-signin");
  GoogleSignin.configure({
    // The server verifies the ID token's audience, and Google mints it for the
    // WEB client id when one is supplied — so this must be the web id.
    webClientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
  });
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (response.type === "cancelled") return null;
    const idToken = response.data?.idToken;
    if (!idToken) throw new Error("Google did not return an identity token.");
    return { idToken, displayName: response.data?.user.name ?? undefined };
  } catch (e) {
    if ((e as { code?: string }).code === statusCodes.SIGN_IN_CANCELLED) return null;
    throw e;
  }
}

/** Resolves `null` when the user cancels. */
export async function appleSignIn(): Promise<ProviderResult | null> {
  const AppleAuthentication = await import("expo-apple-authentication");
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) throw new Error("Apple did not return an identity token.");
    // Apple sends the name ONCE, on first authorization, and only here — never
    // in the token. Forward it or the account is created nameless forever.
    const name = [credential.fullName?.givenName, credential.fullName?.familyName]
      .filter(Boolean)
      .join(" ")
      .trim();
    return {
      idToken: credential.identityToken,
      displayName: name || undefined,
      authorizationCode: credential.authorizationCode ?? undefined,
    };
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return null;
    throw e;
  }
}
