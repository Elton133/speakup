import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { removePushToken, savePushToken } from "@/api/account";

/** The Expo push token for this install, or null where push is unavailable. */
async function currentToken() {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!Device.isDevice || !projectId) return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** Called on sign-out: this device stops receiving the account's notifications. */
export async function unregisterPushNotificationsAsync() {
  const token = await currentToken().catch(() => null);
  if (token) await removePushToken(token).catch(() => undefined);
}

export async function registerForPushNotificationsAsync() {
  if (!Device.isDevice) throw new Error("Use a physical device to register for push notifications.");
  if (process.env.EXPO_OS === "android")
    await Notifications.setNotificationChannelAsync("community", {
      name: "Community activity",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 80, 180],
      lightColor: "#EC5800",
    });
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error("Notification permission was not granted.");
  const token = await currentToken();
  if (!token) throw new Error("Connect this app to an EAS project before registering push notifications.");
  await savePushToken(token);
  return token;
}
