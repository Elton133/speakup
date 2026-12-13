/* Forooms service worker: shows web push notifications and opens the right
   page when one is tapped. It does no caching. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { body: event.data.text() };
  }
  const shows = self.registration.showNotification(data.title || "Forooms", {
    body: data.body || "",
    icon: "/forooms-icon-192.png",
    badge: "/forooms-badge-96.png",
    // The same tag replaces the earlier notification ("Ada and 3 others…").
    tag: data.tag || "forooms",
    renotify: Boolean(data.tag),
    data: { url: data.url || "/activity" },
  });
  // The unread count on the installed app's icon, where the browser allows it.
  const badge =
    typeof data.unread === "number" && "setAppBadge" in navigator
      ? navigator.setAppBadge(data.unread).catch(() => undefined)
      : Promise.resolve();
  event.waitUntil(Promise.all([shows, badge]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const existing = windows.find((client) => client.url.startsWith(self.location.origin));
      return existing ? existing.focus().then(() => existing.navigate(target)) : clients.openWindow(target);
    }),
  );
});
