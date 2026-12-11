import * as Haptics from "expo-haptics";
import type { KidsColor } from "@/api/ages";

/**
 * The kids world is the one place colour runs wild: bright, saturated cards
 * on a deep night-sky background. Everything else in the app stays on `pin`.
 */
export const kids = {
  bg: "#140C33",
  bgDeep: "#0B0620",
  card: "#21184A",
  cardHi: "#2C2160",
  text: "#FFFFFF",
  muted: "#B9B0E6",
  ink: "#1B1033",
  good: "#3DDC97",
  /** Big targets: nothing a child taps is smaller than this. */
  target: 64,
  radius: 28,
} as const;

export const kidsColors: Record<KidsColor, { bg: string; fg: string; soft: string }> = {
  sun: { bg: "#FFC93C", fg: "#2A1C00", soft: "#FFE7A3" },
  coral: { bg: "#FF6B6B", fg: "#2B0606", soft: "#FFC2C2" },
  mint: { bg: "#3DDC97", fg: "#04281A", soft: "#B4F3D7" },
  sky: { bg: "#4CC9F0", fg: "#022633", soft: "#BDEBFA" },
  grape: { bg: "#9B5DE5", fg: "#FFFFFF", soft: "#D9C3F7" },
  pink: { bg: "#F15BB5", fg: "#33001C", soft: "#FAC3E3" },
  orange: { bg: "#EC5800", fg: "#FFFFFF", soft: "#FBC6AC" },
};

export const kidsPalette = Object.keys(kidsColors) as KidsColor[];

/** Little taps of feel. Never throw: haptics are a nicety. */
export const buzz = {
  tap: () => Haptics.selectionAsync().catch(() => undefined),
  pop: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined),
  win: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined),
  oops: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined),
};
