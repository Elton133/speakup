/**
 * Quiet hours: a nightly window in which nothing pushes (notify.ts). Kept
 * apart from notify so it can be tested without a database.
 */

/** Minutes since midnight for "HH:MM", or null when it isn't one. */
function minutesOf(hhmm: string | undefined | null) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/**
 * Is `at` inside the quiet hours start–end in time zone `tz`? A window that
 * crosses midnight (22:00–07:00) wraps; start = end means all day. A bad time
 * zone falls back to UTC rather than failing.
 */
export function inQuietHours(q: { on?: boolean | null; start?: string | null; end?: string | null; tz?: string | null } | null | undefined, at = new Date()) {
  if (!q?.on) return false;
  const start = minutesOf(q.start);
  const end = minutesOf(q.end);
  if (start == null || end == null) return false;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-GB", { timeZone: q.tz || "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  } catch {
    parts = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  }
  const now = Number(parts.find((p) => p.type === "hour")?.value ?? 0) * 60 + Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  if (start === end) return true;
  return start < end ? now >= start && now < end : now >= start || now < end;
}
