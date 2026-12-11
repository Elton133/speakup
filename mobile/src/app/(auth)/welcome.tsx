import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { pin } from "@/theme/pin";

/* eslint-disable @typescript-eslint/no-require-imports -- bundled brand photos */
const DOOR = require("@/assets/brand/step-into-light.png");
const LANTERN = require("@/assets/brand/carry-the-light.png");
const CANDLE = require("@/assets/brand/share-the-light.png");
/* eslint-enable @typescript-eslint/no-require-imports */

const unsplash = (id: string) =>
  ({ uri: `https://images.unsplash.com/photo-${id}?w=700&h=900&fit=crop&auto=format&q=70` }) as const;

/**
 * What the collage cycles through: the brand photos plus Unsplash pictures
 * (free to use under the Unsplash License). Each tile starts on a different
 * picture so no two tiles match.
 */
const POOL = [
  DOOR,
  unsplash("1504052434569-70ad5836ab65"), // open Bible
  CANDLE,
  unsplash("1511632765486-a01980e01a18"), // friends at sunset
  unsplash("1476234251651-f353703a034d"), // children reading
  unsplash("1438232992991-995b7058bbb3"), // worship
  LANTERN,
  unsplash("1491438590914-bc09fcaaf77a"), // friends laughing
  unsplash("1490730141103-6cac27aaab94"), // reflection at sunset
  unsplash("1529156069898-49953e39b3ac"), // group on a hill
  unsplash("1544027993-37dbfe43562a"), // reaching hands
];

/** One tile changes at a time, each in turn. */
const STEP_MS = 1400;

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://speakup.forum";
const ORANGE = "#EC5800";

/**
 * The collage, laid out on the design's 390pt-wide frame and scaled to the
 * screen. Cards that touch a screen edge are square on that side.
 */
const TILES = [
  { start: 2, x: 0, y: 0, w: 150, h: 178, edge: "left" },
  { start: 6, x: 238, y: 0, w: 152, h: 85, edge: "right" },
  { start: 4, x: 306, y: 198, w: 52, h: 114, edge: "none" },
  { start: 8, x: 0, y: 298, w: 137, h: 198, edge: "left" },
  { start: 10, x: 298, y: 364, w: 92, h: 110, edge: "right" },
  { start: 0, x: 83, y: 99, w: 223, h: 297, edge: "none" },
] as const;

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  // Shrink the collage on short screens so the buttons always fit.
  const scale = Math.min(width / 390, (height * 0.56) / 496);

  // A rotating wave: every STEP_MS the next tile in turn moves to its next
  // picture. Reduce Motion keeps the collage still.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduced) return;
    POOL.forEach((item) => {
      if (typeof item === "object") Image.prefetch(item.uri).catch(() => undefined);
    });
    const id = setInterval(() => setTick((t) => t + 1), STEP_MS);
    return () => clearInterval(id);
  }, [reduced]);

  const open = (path: string) => WebBrowser.openBrowserAsync(`${WEB}${path}`).catch(() => undefined);

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <View style={{ height: 496 * scale }}>
        {TILES.map((tile, i) => {
          const r = 22 * scale;
          return (
            <Animated.View
              key={i}
              entering={reduced ? undefined : FadeIn.delay(80 * i).duration(600)}
              style={{
                position: "absolute",
                left: tile.x * scale,
                top: tile.y * scale,
                width: tile.w * scale,
                height: tile.h * scale,
                overflow: "hidden",
                borderCurve: "continuous",
                borderTopLeftRadius: tile.edge === "left" || tile.y === 0 ? 0 : r,
                borderBottomLeftRadius: tile.edge === "left" ? 0 : r,
                borderTopRightRadius: tile.edge === "right" || tile.y === 0 ? 0 : r,
                borderBottomRightRadius: tile.edge === "right" ? 0 : r,
              }}
            >
              <Image
                source={POOL[(tile.start + Math.floor((tick + TILES.length - 1 - i) / TILES.length)) % POOL.length]}
                alt=""
                contentFit="cover"
                transition={{ duration: 700, effect: "cross-dissolve" }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          );
        })}
      </View>

      <Animated.View
        entering={reduced ? undefined : FadeInDown.delay(300).duration(600)}
        style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
      >
        <BrandMark size={52} />
        <Text maxFontSizeMultiplier={1.3} style={styles.headline}>
          Find the courage{"\n"}to speak up
        </Text>

        <View style={styles.buttons}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/sign-up")}
            style={({ pressed }) => [styles.button, { backgroundColor: ORANGE }, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.buttonLabel}>Sign up</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/sign-in")}
            style={({ pressed }) => [styles.button, { backgroundColor: pin.fill }, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.buttonLabel}>Log in</Text>
          </Pressable>
        </View>

        <Text style={styles.legal}>
          By continuing, you agree to SpeakUp&apos;s{" "}
          <Text style={styles.link} onPress={() => open("/terms")}>
            Terms of Service
          </Text>{" "}
          and acknowledge that you&apos;ve read our{" "}
          <Text style={styles.link} onPress={() => open("/privacy")}>
            Privacy Policy
          </Text>
          .
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottom: { flex: 1, justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 24 },
  headline: {
    marginTop: 14,
    color: pin.text,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: "600",
    letterSpacing: -0.6,
    textAlign: "center",
  },
  buttons: { alignSelf: "stretch", gap: 8, marginTop: 22 },
  button: {
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  buttonLabel: { color: pin.text, fontSize: 17, fontWeight: "600" },
  legal: { marginTop: 20, color: pin.muted, fontSize: 12, lineHeight: 16, textAlign: "center" },
  link: { color: pin.text, textDecorationLine: "underline" },
});
