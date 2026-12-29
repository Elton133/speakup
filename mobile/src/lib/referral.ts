import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "@/lib/api-client";

const KEY = "forooms.referral";

/** Remembers whose invite link opened the app, until the person signs up. */
export async function rememberReferral(handle: string) {
  const clean = handle.replace(/^@/, "").trim();
  if (clean) await AsyncStorage.setItem(KEY, clean).catch(() => undefined);
}

/** After sign-up: tells the server who invited them (once), then forgets it. */
export async function reportReferral() {
  const ref = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!ref) return;
  try {
    await api("/users/me/referral", { method: "POST", data: { ref } });
  } finally {
    await AsyncStorage.removeItem(KEY).catch(() => undefined);
  }
}
