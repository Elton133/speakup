import { Text as NativeText, StyleSheet, type TextProps, type TextStyle } from "react-native";

/**
 * Text scaling is ON — `allowFontScaling` defaults to true and is deliberately
 * left alone, because switching it off is how apps quietly stop supporting
 * Dynamic Type.
 *
 * What is capped is how far it goes. Much of this app's chrome lives in
 * fixed-height containers — pills, badges, tab labels, avatar initials — and at
 * the largest accessibility sizes unbounded text does not reflow, it clips.
 * 1.6x is roughly Apple's "Accessibility Medium": a genuinely large step up
 * that still fits the layout.
 *
 * Long-form content should not be capped this tightly. Prose that sits in a
 * flexible container — post bodies, comments, article copy — passes a higher
 * `maxFontSizeMultiplier` (or `undefined` for no cap) to scale the whole way.
 */
export const MAX_FONT_SCALE_CHROME = 1.6;

/**
 * `fontWeight` → the registered font file that actually draws that weight.
 *
 * Google Sans Flex is a variable font, and **Android cannot select a weight out
 * of one**. Each cut is registered as its own family in `app/_layout.tsx`, so a
 * bare `fontWeight: "900"` on Android does not reach the Black file — it asks
 * the system to fake bold the Regular one. Every heading in the app was being
 * synthesised rather than drawn.
 *
 * iOS resolves the weight correctly on its own, which is exactly why this went
 * unnoticed: the simulator most of this was built in is the one platform where
 * the bug is invisible.
 */
const GOOGLE_SANS = "GoogleSansFlex";
const GOOGLE_SANS_BY_WEIGHT: Record<string, string> = {
  "100": GOOGLE_SANS,
  "200": GOOGLE_SANS,
  "300": GOOGLE_SANS,
  "400": GOOGLE_SANS,
  "500": GOOGLE_SANS,
  normal: GOOGLE_SANS,
  "600": "GoogleSansFlex SemiBold",
  "700": "GoogleSansFlex Bold",
  bold: "GoogleSansFlex Bold",
  // The design system tops out at Bold. Older screens asked for 800/900
  // throughout; they now land on Bold instead of ExtraBold/Black.
  "800": "GoogleSansFlex Bold",
  "900": "GoogleSansFlex Bold",
};

function resolveFamily(family: string | undefined, weight: TextStyle["fontWeight"]) {
  const key = String(weight ?? "400");

  // Flexing (the old display face) is retired: one family, Google Sans Flex.
  if (family === "Flexing" || family === "Flexing-Bold") {
    return GOOGLE_SANS_BY_WEIGHT[family === "Flexing-Bold" ? "700" : key] ?? GOOGLE_SANS;
  }
  // An explicitly chosen face that is not ours — leave it entirely alone.
  if (family && family !== GOOGLE_SANS) return family;

  return GOOGLE_SANS_BY_WEIGHT[key] ?? GOOGLE_SANS;
}

export function AppText({ style, maxFontSizeMultiplier, ...props }: TextProps) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const family = resolveFamily(flat?.fontFamily, flat?.fontWeight);

  return (
    <NativeText
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? MAX_FONT_SCALE_CHROME}
      style={[
        style,
        // `fontWeight` is cleared once a face is chosen. The named file already
        // carries the weight; leaving the numeric value on top asks iOS to
        // synthesise *more* bold over an already-black cut, which thickens and
        // smears the glyphs instead of doing nothing.
        { fontFamily: family, fontWeight: undefined },
      ]}
      {...props}
    />
  );
}
