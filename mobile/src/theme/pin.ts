/**
 * Tokens for the redesigned, dark-only screens (home, search, saved, inbox,
 * account). Measured off the reference designs at 3x and converted to points.
 *
 * Kept apart from `social.ts` on purpose: screens move to this system one at a
 * time, and the older screens keep reading the palette they were built on.
 */
export const pin = {
  bg: "#000000",
  /** Bottom sheets: black like the pages; a thin edge sets them apart. */
  sheet: "#000000",
  /** The thin edge around sheets and drawers, and hairline borders. */
  edge: "#262626",
  /** Buttons and chips sitting on the page or a sheet: Follow, Edit profile. */
  fill: "#1C1C1C",
  /** Grouped cards on the page: the account card, the Memories row. */
  card: "#121212",
  /** The fallback tab pill, where there is no glass. */
  tab: "#1A1A1A",
  text: "#FFFFFF",
  muted: "#A5A5A0",
  hairline: "#3A3A3A",
  backdrop: "rgba(0,0,0,0.55)",
} as const;

export const pinRadius = {
  /** Feed cards. */
  card: 16,
  /** Tab pills and big square buttons. */
  pill: 20,
  /** Sheet top corners. */
  sheet: 32,
} as const;

/**
 * Text-only posts have no image, so they render as coloured tiles. A tile's
 * colour comes from the post id, so the same post keeps the same colour.
 */
export const tileColors = [
  { bg: "#EC5800", fg: "#FFFFFF" },
  { bg: "#F7DDD0", fg: "#1B1B1B" },
  { bg: "#BCE7E1", fg: "#10221F" },
  { bg: "#E7DDFC", fg: "#1D1730" },
  { bg: "#F6E7A7", fg: "#2A2410" },
  { bg: "#1F3B2D", fg: "#EAF4EE" },
  { bg: "#2B2B6B", fg: "#ECECFF" },
] as const;

export function tileColorFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return tileColors[Math.abs(hash) % tileColors.length];
}
