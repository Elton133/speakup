/**
 * "Is it time for today's question there?" Kept apart from the scheduler
 * (lib/schedule.ts) so it can be tested without a database.
 */

export const DEFAULT_TZ = "Africa/Accra";
/** Local hour the nudge goes out. */
export const SEND_HOUR = 9;
/**
 * How long after SEND_HOUR a missed nudge may still go out (a restart, a
 * sleeping server). After that it waits for tomorrow rather than arriving
 * in the afternoon.
 */
export const SEND_WINDOW_HOURS = 3;

function formatter(tz: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** The local date ("YYYY-MM-DD") and hour in `tz`. A bad or empty zone falls back to Accra. */
export function localClock(at: Date, tz?: string | null) {
  let f: Intl.DateTimeFormat;
  try {
    f = formatter(tz || DEFAULT_TZ);
  } catch {
    f = formatter(DEFAULT_TZ);
  }
  const parts = Object.fromEntries(f.formatToParts(at).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/**
 * The local date to send today's question for, when `at` falls in the send
 * window (09:00 to before 12:00 local), else null. The caller records one send
 * per person per local date, so calling this every few minutes is safe.
 */
export function dailyDueDate(at: Date, tz?: string | null): string | null {
  const { date, hour } = localClock(at, tz);
  return hour >= SEND_HOUR && hour < SEND_HOUR + SEND_WINDOW_HOURS ? date : null;
}
