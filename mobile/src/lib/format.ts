/** `4280` -> `"4.2K"`. */
export function formatCount(value: number): string {
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(Math.floor(value / 100) / 10).toFixed(1).replace(/\.0$/, "")}K`;
  return `${(Math.floor(value / 100_000) / 10).toFixed(1).replace(/\.0$/, "")}M`;
}

/**
 * An ISO timestamp as a compact age: `"8m"`, `"3h"`, `"2d"`.
 *
 * Deliberately short — it sits inline after a handle, where a full date pushes
 * the name out of the row on a narrow screen. Anything past a year falls back
 * to a date, because "437d" tells nobody anything.
 */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";

  const seconds = Math.round((now - then) / 1000);
  // Clock skew between device and server can put a fresh post slightly in the
  // future; "now" is truer there than a negative age.
  if (seconds < 60) return "now";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (days < 365) return `${weeks}w`;

  return new Date(iso).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

/** The same timestamp spelled out, for a detail screen and for a11y labels. */
export function fullTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** `"Ama Owusu"` -> `"AO"`. Falls back to the first character. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
