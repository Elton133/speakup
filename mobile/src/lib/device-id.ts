import * as SecureStore from "expo-secure-store";

const DEVICE_KEY = "speakup.device";
let deviceId: Promise<string> | null = null;

/**
 * A random id for this install, sent as `X-Device-Id` on every request. It is
 * not an identity and unlocks nothing: it lets the feed learn before sign-up
 * and carry that over when the person creates an account.
 */
export function getDeviceId() {
  deviceId ??= (async () => {
    const stored = await SecureStore.getItemAsync(DEVICE_KEY).catch(() => null);
    if (stored) return stored;
    const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let id = "";
    for (let i = 0; i < 32; i++) id += alphabet[Math.floor(Math.random() * alphabet.length)];
    await SecureStore.setItemAsync(DEVICE_KEY, id).catch(() => {});
    return id;
  })();
  return deviceId;
}
