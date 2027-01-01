import { useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

/**
 * Account controls that sit between features: signing other devices out,
 * changing your password, clearing notifications and quiet hours.
 * Server: modules/auth (password, logout-others, logout-all) and
 * modules/notifications (DELETE, preferences.quietHours).
 */

/* ------------------------------------------------------- sign-in ---- */

/** Sets a new password. `current` is needed when the account already has one. Other devices are signed out. */
export function changePassword(input: { current?: string; next: string; code?: string }) {
  return api<void>("/auth/password", { method: "POST", data: input });
}

/** No password yet: emails a 6-digit code that proves it's you before one is set. */
export function sendPasswordCode() {
  return api<{ sent: boolean; to: string }>("/auth/password/code", { method: "POST" });
}

/** Signs out every other device; this one stays in. Resolves to how many were signed out. */
export function signOutOtherDevices() {
  return api<{ revoked: number }>("/auth/logout-others", { method: "POST" });
}

/** Revokes every session, this one included (then sign out locally). */
export function signOutEverywhere() {
  return api<void>("/auth/logout-all", { method: "POST" });
}

/* ------------------------------------------------- notifications ---- */

const NOTIFICATIONS = ["notifications"] as const;
const PREFS = ["notifications", "prefs"] as const;

type Page = { notifications: { id: string; read: boolean }[]; nextCursor: string | null; unread: number };

/** Deletes one notification (gone at once; back if the server says no). */
export function useDeleteNotification() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/notifications/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: NOTIFICATIONS, exact: true });
      client.setQueryData<InfiniteData<Page>>(NOTIFICATIONS, (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((p) => {
                const gone = p.notifications.find((n) => n.id === id);
                return {
                  ...p,
                  notifications: p.notifications.filter((n) => n.id !== id),
                  unread: gone && !gone.read ? Math.max(0, p.unread - 1) : p.unread,
                };
              }),
            }
          : old,
      );
    },
    onError: () => client.invalidateQueries({ queryKey: NOTIFICATIONS, exact: true }),
  });
}

/** Clears every notification you have. */
export function useClearNotifications() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>("/notifications", { method: "DELETE" }),
    onSuccess: () =>
      client.setQueryData<InfiniteData<Page>>(NOTIFICATIONS, (old) =>
        old ? { pages: [{ notifications: [], nextCursor: null, unread: 0 }], pageParams: old.pageParams.slice(0, 1) } : old,
      ),
    onSettled: () => client.invalidateQueries({ queryKey: NOTIFICATIONS, exact: true }),
  });
}

/* --------------------------------------------------- quiet hours ---- */

/** "HH:MM" in `tz`; no pushes between start and end (the in-app list still fills up). */
export type QuietHours = { on: boolean; start: string; end: string; tz: string };

type PrefsWithQuiet = Record<string, unknown> & { quietHours?: QuietHours };

const DEFAULT_QUIET: QuietHours = { on: false, start: "22:00", end: "07:00", tz: "UTC" };

/** This phone's time zone, e.g. "Africa/Accra". */
export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Reads quiet hours from the same cached preferences as the notification switches. */
export function useQuietHours() {
  return useQuery({
    queryKey: PREFS,
    queryFn: () => api<PrefsWithQuiet>("/notifications/preferences"),
    select: (d: PrefsWithQuiet) => ({ ...DEFAULT_QUIET, ...(d.quietHours ?? {}) }),
  });
}

/** Changes quiet hours. Always sends this phone's time zone along. */
export function useSetQuietHours() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Omit<QuietHours, "tz">>) =>
      api<PrefsWithQuiet>("/notifications/preferences", { method: "PATCH", data: { quietHours: { ...patch, tz: deviceTimeZone() } } }),
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: PREFS });
      const previous = client.getQueryData<PrefsWithQuiet>(PREFS);
      if (previous) client.setQueryData<PrefsWithQuiet>(PREFS, { ...previous, quietHours: { ...DEFAULT_QUIET, ...previous.quietHours, ...patch } });
      return { previous };
    },
    onError: (_e, _p, ctx) => ctx?.previous && client.setQueryData(PREFS, ctx.previous),
    onSuccess: (data) => client.setQueryData(PREFS, data),
  });
}
