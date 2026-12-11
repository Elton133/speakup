import { useTheme } from "./theme-preference";

/**
 * The social palette.
 *
 * Light and dark share every key, so a screen adopts dark mode by swapping
 * `social.x` for `useSocial().x` and changing nothing else.
 *
 * Three groups of keys behave differently, and the difference is the whole
 * point of the type:
 *
 * 1. **Scheme keys** (`surface`, `soft`, `raised`, `line`, `ink`, `muted`)
 *    invert with the scheme. These are the page and the text on it.
 * 2. **The fill pair** (`black` / `white`) is a dark surface carrying light
 *    content, in BOTH schemes. A primary button is dark-on-cream in light mode
 *    and stays dark-with-light-text in dark mode — it is not an inversion of
 *    the page, so it must not flip to cream when the canvas goes black. It only
 *    lifts far enough off true black to stay visible against a dark page.
 * 3. **The accent pair** (`mint` / `lavender` / `peach` / `yellow` +
 *    `onAccent` / `onAccentMuted`) is a pastel surface carrying dark content,
 *    in BOTH schemes. The pastels are the brand and they read well on a dark
 *    page, so they do not change; what sits on them therefore must not change
 *    either. Never put `ink` on an accent — it flips and disappears in dark
 *    mode. That is what `onAccent` is for.
 */
export type SocialColors = {
  /** Page background. */
  surface: string;
  /** A deeper wash of the page, behind grouped content. */
  canvas: string;
  /** Subtle filled surface sitting on `surface`. */
  soft: string;
  /** Elevated surface sitting above `soft` — chips, sheets, inner cards. */
  raised: string;
  /** Hairline separator. */
  line: string;
  /** Primary text. */
  ink: string;
  /** Secondary text. */
  muted: string;
  /** Filled surface: primary buttons, dark feature cards. Dark in BOTH schemes. */
  black: string;
  /** Content sitting on `black`. Light in BOTH schemes. */
  white: string;
  /**
   * Secondary content on a `black` fill. Like `white`, it does NOT invert —
   * the hero cards and onboarding are dark in both schemes, so their muted
   * text has to be dark-ground muted in both too. Six files were inventing
   * this at five different alphas before it existed.
   */
  whiteMuted: string;
  mint: string;
  mintStrong: string;
  lavender: string;
  peach: string;
  yellow: string;
  sky: string;
  /** The liked heart. A warm red in both schemes, lifted for a dark page. */
  like: string;
  /**
   * Warm emphasis for eyebrows and small labels — the one accent meant to be
   * read as TEXT. The pastels are surfaces and fail contrast at caption size.
   */
  signal: string;
  /** Primary content sitting on an accent. Dark in BOTH schemes. */
  onAccent: string;
  /** Secondary content sitting on an accent. Dark in BOTH schemes. */
  onAccentMuted: string;
  /**
   * The filled portion of a progress track — a poll result bar, a meter.
   *
   * Two keys because the bar appears on two different grounds and WCAG 1.4.11
   * asks for 3:1 on a graphic that carries information. `meter` sits on `soft`,
   * which inverts, so it inverts too. `meterOnAccent` sits on `mint`, which is
   * light in BOTH schemes, so it must stay dark in both — same reasoning as
   * `onAccent`.
   *
   * Measured: every previous value failed. `raised`-on-`soft` was 1.12:1 in
   * light and 1.08:1 in dark; black-at-10%-on-mint was 1.25:1. All four states
   * of the poll bar were invisible.
   */
  meter: string;
  meterOnAccent: string;
  danger: string;
};

export const socialLight: SocialColors = {
  surface: "#FFFEFC",
  canvas: "#F3EFEC",
  soft: "#F4F2F0",
  raised: "#FFFFFF",
  line: "#E7E3E0",
  ink: "#111117",
  muted: "#686875",
  black: "#080808",
  white: "#FFFFFF",
  whiteMuted: "rgba(255,255,255,.62)",
  mint: "#BCE7E1",
  mintStrong: "#8FD4CB",
  lavender: "#E7DDFC",
  peach: "#F7DDD0",
  yellow: "#F6E7A7",
  sky: "#CFE8F8",
  like: "#E8384F",
  signal: "#B95F3B",
  onAccent: "#111117",
  onAccentMuted: "#55555F",
  meter: "#3E9183",
  meterOnAccent: "#2B6F64",
  danger: "#D84D5C",
};

export const socialDark: SocialColors = {
  // Aligned with the redesign tokens in theme/pin.ts, so screens still on this
  // palette sit in the same system: true black page, warm greys, one orange.
  surface: "#000000",
  canvas: "#000000",
  soft: "#191917",
  raised: "#222220",
  line: "#2A2A27",
  ink: "#FFFFFF",
  muted: "#A5A5A0",
  // Filled surfaces: hero cards, dark panels. Buttons use PillButton, which
  // now fills with the brand orange instead.
  black: "#191917",
  white: "#FFFFFF",
  whiteMuted: "rgba(255,255,255,.62)",
  mint: "#BCE7E1",
  mintStrong: "#8FD4CB",
  lavender: "#E7DDFC",
  peach: "#F7DDD0",
  yellow: "#F6E7A7",
  sky: "#CFE8F8",
  like: "#FF3040",
  signal: "#EC5800",
  onAccent: "#111117",
  onAccentMuted: "#55555F",
  meter: "#EC5800",
  meterOnAccent: "#2B6F64",
  danger: "#E8737F",
};

export const socialRadius = { sm: 14, md: 20, lg: 28, xl: 34, pill: 999 } as const;

/**
 * Spacing and type scales.
 *
 * These moved here from the retired `theme/tokens.ts`. Keeping them is the
 * point of that retirement: the old file was the only place in the app with a
 * scale, so deleting it outright would have left every screen on ad-hoc
 * numbers. Values match the old scale so migrated screens do not shift.
 */
export const socialSpacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const socialType = {
  display: { fontFamily: "GoogleSansFlex Bold", fontSize: 34, lineHeight: 38 },
  title: { fontFamily: "GoogleSansFlex SemiBold", fontSize: 24, lineHeight: 28 },
  body: { fontFamily: "GoogleSansFlex", fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: "GoogleSansFlex", fontSize: 12, lineHeight: 16 },
  label: { fontFamily: "GoogleSansFlex", fontSize: 16, lineHeight: 20 },
  input: { fontFamily: "GoogleSansFlex", fontSize: 16, lineHeight: 22 },
} as const;

/** The social palette for the resolved scheme. Honours a manual theme override. */
export function useSocial(): SocialColors {
  return useTheme().scheme === "dark" ? socialDark : socialLight;
}

/**
 * Whether dark content or light content belongs on `color`.
 *
 * Screens used to branch on `circle.color === social.black`, which silently
 * never matched — the dark Circle's data colour is `#111117` while
 * `social.black` was `#080808`, so every dark card took the light branch and
 * rendered near-black text on a near-black background. Comparing against a
 * palette value is also unsafe now that palette values move with the scheme.
 * Measuring the colour instead is correct for any data colour, in either scheme.
 *
 * Uses the WCAG relative-luminance threshold (0.179) rather than a naive
 * average, so mid-tone pastels resolve the way the eye actually sees them.
 */
export function isDarkColor(color: string): boolean {
  const hex = color.replace("#", "");
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((char) => char + char)
          .join("")
      : hex;
  if (full.length < 6) return false;
  const channel = (offset: number) => {
    const srgb = parseInt(full.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  return luminance <= 0.179;
}

/**
 * Static light tokens, kept so screens that have not adopted `useSocial()` yet
 * keep compiling. Prefer `useSocial()` in new work.
 */
export const social = socialDark;
