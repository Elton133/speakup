export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 24, full: 999 } as const;
export const type = {
  display: { fontFamily: "Flexing", fontSize: 42, lineHeight: 44 },
  title: { fontFamily: "Flexing-Bold", fontSize: 28, lineHeight: 31 },
  body: { fontFamily: "GoogleSansFlex", fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: "GoogleSansFlex", fontSize: 12, lineHeight: 16 },
  label: { fontFamily: "GoogleSansFlex", fontSize: 16, lineHeight: 20 },
  input: { fontFamily: "GoogleSansFlex", fontSize: 16, lineHeight: 22 },
} as const;

/**
 * Colour tokens. Light and dark share every key, and `ink`/`white` are a
 * deliberate contrast PAIR: anything drawn as `backgroundColor: ink` with
 * `color: white` stays correctly inverted in either scheme, so screens migrate
 * by swapping `palette.x` for `useColors().x` with no other edits.
 */
export type ThemeColors = {
  ink: string;
  charcoal: string;
  grey: string;
  paper: string;
  white: string;
  ember: string;
  emberSoft: string;
  signal: string;
  danger: string;
  line: string;
  surfaceMuted: string;
  canvas: string;
  stone: string;
  stoneSoft: string;
  glassLight: string;
  outlineStrong: string;
  cardWarm: string;
  noticeHighlight: string;
  patternTint: string;
  /** Filled surfaces: primary buttons, avatars, feature cards. Dark in BOTH
   *  schemes — it is not an inversion of the page, so it must not flip to
   *  cream when the canvas goes black. */
  fill: string;
  /** Content sitting on `fill`. Light in both schemes, for the same reason. */
  onFill: string;
  /** Backdrop behind media and modals. */
  scrim: string;
  /** Warm emphasis wash: selected media buttons, the highlighted verse. */
  highlight: string;
};

/* Previous light palette, retained temporarily while the new direction is evaluated.
 * ink #0B0B0B · charcoal #494949 · grey #7C7A7A · paper #F1EFE9
 * white #FFFFFF · ember #F0A43A · emberSoft #FFD88A · signal #F2003C
 * danger #A63A32 · line #D9D5CC · surfaceMuted #F7F5F0 · canvas #E8E4DC
 * stone #D8D1C5 · stoneSoft #E5DFD5 · outlineStrong #8F877A
 * cardWarm #F0ECE4 · noticeHighlight #FFF4DC · highlight #FFF3DA
 */
export const lightColors: ThemeColors = {
  ink: "#101522",
  charcoal: "#4F5552",
  grey: "#6D706F",
  paper: "#F4EFE5",
  white: "#FFFCF7",
  ember: "#E8A83E",
  emberSoft: "#F4D28B",
  signal: "#B95F3B",
  danger: "#A63D40",
  line: "rgba(16,21,34,.09)",
  surfaceMuted: "#F8F4EC",
  canvas: "#F4EFE5",
  stone: "#E4DBCD",
  stoneSoft: "#EEE7DC",
  glassLight: "rgba(255,252,247,.76)",
  outlineStrong: "#74806A",
  cardWarm: "#EEE4D5",
  noticeHighlight: "#FBF1D8",
  patternTint: "#101522",
  fill: "#101522",
  onFill: "#FFFCF7",
  scrim: "#090D16",
  highlight: "#FBF1D8",
};

/* Previous dark palette, retained temporarily while the new direction is evaluated.
 * ink #F3F1EA · charcoal #C6C2B8 · grey #938D82 · paper #060504
 * white #0A0908 · ember #F6B65C · emberSoft #3C2F17 · signal #FF5473
 * danger #E4736A · line #38322C · surfaceMuted #121010 · canvas #000000
 * stone #16130F · stoneSoft #1C1916 · outlineStrong #736C63
 * cardWarm #0C0A09 · noticeHighlight #1A1409 · highlight #241B0C
 */
export const darkColors: ThemeColors = {
  ink: "#F5F0E7",
  charcoal: "#C9C3B8",
  grey: "#AAA69E",
  paper: "#090D16",
  white: "#141A26",
  ember: "#F2B854",
  emberSoft: "#47371F",
  signal: "#D67850",
  danger: "#D96368",
  line: "rgba(245,240,231,.1)",
  surfaceMuted: "#171D29",
  canvas: "#090D16",
  stone: "#1C1A17",
  stoneSoft: "#202331",
  glassLight: "rgba(20,26,38,.78)",
  outlineStrong: "#9AAA8C",
  cardWarm: "#1C1A17",
  noticeHighlight: "#282116",
  patternTint: "#F5F0E7",
  fill: "#20293A",
  onFill: "#F5F0E7",
  scrim: "#090D16",
  highlight: "#2B2418",
};

export type ThemeShadows = { card: string; raised: string };
export const lightShadows: ThemeShadows = {
  card: "0 2px 10px rgba(32,27,20,.055)",
  raised: "0 8px 24px rgba(32,27,20,.09)",
};
export const darkShadows: ThemeShadows = {
  card: "0 2px 10px rgba(0,0,0,.45)",
  raised: "0 8px 24px rgba(0,0,0,.55)",
};

export type Theme = {
  scheme: "light" | "dark";
  colors: ThemeColors;
  shadows: ThemeShadows;
  /** The doodle texture needs to sit back further on a dark ground. */
  patternOpacity: number;
};
export const lightTheme: Theme = {
  scheme: "light",
  colors: lightColors,
  shadows: lightShadows,
  patternOpacity: 0.07,
};
export const darkTheme: Theme = {
  scheme: "dark",
  colors: darkColors,
  shadows: darkShadows,
  // Slightly stronger than it would need on a lifted canvas: on true black the
  // texture is the only thing keeping large empty areas from reading as a void.
  patternOpacity: 0.055,
};

/**
 * Static light tokens, kept so screens that have not adopted `useColors()` yet
 * keep compiling. Prefer `useColors()` / `useTheme()` in new work.
 */
export const palette = lightColors;
export const shadows = lightShadows;
