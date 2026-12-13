"use client";

import { api } from "./forooms-api";

/**
 * Web push for this browser: the service worker (/sw.js) shows the
 * notifications; this file turns them on and off. The API keeps the
 * subscription and decides what to send (the same rules as phone push).
 */

export type PushState =
  /** This browser can't do web push at all. */
  | "unsupported"
  /** iPhone/iPad Safari: only works once Forooms is added to the Home Screen. */
  | "needs-install"
  /** The server has no keys yet, so it can't send. */
  | "unavailable"
  /** The person blocked notifications for this site in the browser. */
  | "denied"
  | "off"
  | "on";

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function serverKey() {
  const { publicKey } = await api<{ publicKey: string | null }>("/notifications/web-push/key");
  return publicKey;
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration("/")) ?? navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function pushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return isIOS() && !isInstalled() ? "needs-install" : "unsupported";
  if (!(await serverKey())) return "unavailable";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Must be called from a click: browsers only show the permission prompt then. */
export async function enablePush(): Promise<PushState> {
  const key = await serverKey();
  if (!key) return "unavailable";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(key) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await api("/notifications/web-push", { method: "POST", json: { endpoint: json.endpoint, keys: json.keys } });
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api("/notifications/web-push", { method: "DELETE", json: { endpoint: sub.endpoint } }).catch(() => undefined);
    await sub.unsubscribe();
  }
  return "off";
}

/**
 * On sign-out this browser stops receiving the account's notifications.
 * Runs while the session is still valid, so the API can drop it.
 */
export async function forgetPushOnSignOut() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    await disablePush();
  } catch {
    /* signing out must never fail because of push */
  }
}

/** Keeps the API's copy fresh (browsers rotate subscriptions now and then). */
export async function refreshPushSubscription() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await api("/notifications/web-push", { method: "POST", json: { endpoint: json.endpoint, keys: json.keys } }).catch(() => undefined);
}

function urlBase64ToBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
