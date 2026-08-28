const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Compact stamps for dense lists: "now", "4m", "2h", "Yesterday", "3d", "12 Aug". */
export function relativeTime(value: string | number | Date, now: Date = new Date()) {
  const then = value instanceof Date ? value : new Date(value);
  const ms = now.getTime() - then.getTime();
  if (Number.isNaN(ms)) return "";
  if (ms < MINUTE) return "now";
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)}m`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h`;
  if (ms < 2 * DAY) return "Yesterday";
  if (ms < 7 * DAY) return `${Math.floor(ms / DAY)}d`;
  const sameYear = then.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(then);
}
