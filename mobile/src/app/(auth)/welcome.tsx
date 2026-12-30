import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type ImageSourcePropType } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  Keyframe,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { EASE_OUT } from "@/theme/motion";

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";
const ORANGE = "#EC5800";

// People together (Unsplash, free to use). Bundled, so the first screen never
// waits on the network.
/* eslint-disable @typescript-eslint/no-require-imports */
const PHOTOS = {
  sunset: require("@/assets/images/welcome-bg.jpg"), // friends arm in arm at sunset
  sea: require("@/assets/images/welcome-2.jpg"), // friends by the sea
  bench: require("@/assets/images/welcome-3.jpg"), // laughing on a bench
  laptop: require("@/assets/images/welcome-4.jpg"), // a joke over a laptop
};
/* eslint-enable @typescript-eslint/no-require-imports */

const SLIDES = [PHOTOS.sunset, PHOTOS.sea, PHOTOS.bench, PHOTOS.laptop];
const PHOTO_EVERY = 6000;
const PHOTO_IN = FadeIn.duration(1600).easing(Easing.inOut(Easing.quad));
// The outgoing photo stays solid underneath until the new one has fully
// faded in over it, so the crossfade never dips toward black.
const PHOTO_OUT = new Keyframe({
  0: { opacity: 1 },
  99: { opacity: 1 },
  100: { opacity: 0 },
}).duration(1700);

/**
 * One photo at a time, each drifting slowly closer, crossfading into the
 * next, and fading into the black below. Reduce Motion keeps the first photo, still.
 */
function Slideshow({ reduced }: { reduced: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), PHOTO_EVERY);
    return () => clearInterval(timer);
  }, [reduced]);
  return (
    <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View
        key={index}
        entering={reduced || index === 0 ? undefined : PHOTO_IN}
        exiting={reduced ? undefined : PHOTO_OUT}
        style={StyleSheet.absoluteFill}
      >
        <Slide source={SLIDES[index]} reduced={reduced} />
      </Animated.View>
      {/* Dark under the status bar and the wordmark, clear through the
          faces, deepening behind the headline so it reads, black by the buttons. */}
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity="0.7" />
            <Stop offset="0.2" stopColor="#000000" stopOpacity="0.05" />
            <Stop offset="0.45" stopColor="#000000" stopOpacity="0.15" />
            <Stop offset="0.72" stopColor="#000000" stopOpacity="0.72" />
            <Stop offset="1" stopColor="#000000" stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fade)" />
      </Svg>
    </View>
  );
}

/** One photo with a slow push-in that lasts past the crossfade. */
function Slide({ source, reduced }: { source: ImageSourcePropType; reduced: boolean }) {
  const zoom = useSharedValue(reduced ? 1 : 1.12);
  useEffect(() => {
    if (!reduced) zoom.set(withTiming(1, { duration: PHOTO_EVERY + 1600, easing: Easing.out(Easing.quad) }));
  }, [reduced, zoom]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: zoom.get() }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={source} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/* ---------------------------------------------------------- welcomes ---- */

/**
 * "Welcome", in Ghana's languages first, then from further away. The
 * language is noted here for whoever edits the list; only the word is shown.
 */
const WELCOMES = [
  { word: "akwaaba", lang: "Twi" },
  { word: "woezɔ", lang: "Ewe" },
  { word: "barka da zuwa", lang: "Hausa" },
  { word: "maraaba", lang: "Dagbani" },
  { word: "karibu", lang: "Swahili" },
  { word: "ẹ kú àbọ̀", lang: "Yoruba" },
  { word: "nnọọ", lang: "Igbo" },
  { word: "bienvenue", lang: "French" },
  { word: "bem-vindo", lang: "Portuguese" },
  { word: "welcome", lang: "English" },
] as const;
const WELCOME_EVERY = 3200;

// The word rises 8px as it fades in; the outgoing one lifts away a little
// faster, so the two cross over rather than queue.
const WELCOME_IN = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 8 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.bezier(0.22, 1, 0.36, 1) },
}).duration(900);
const WELCOME_OUT = new Keyframe({
  0: { opacity: 1, transform: [{ translateY: 0 }] },
  100: { opacity: 0, transform: [{ translateY: -8 }], easing: Easing.bezier(0.64, 0, 0.78, 0) },
}).duration(550);

/** Screen readers hear one steady "Welcome"; Reduce Motion keeps "akwaaba" still. */
function Welcomes({ reduced }: { reduced: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % WELCOMES.length), WELCOME_EVERY);
    return () => clearInterval(timer);
  }, [reduced]);
  const item = WELCOMES[index];
  return (
    <View accessible accessibilityLabel="Welcome" style={styles.welcomeSlot}>
      <Animated.View key={item.word} entering={reduced ? undefined : WELCOME_IN} exiting={reduced ? undefined : WELCOME_OUT} style={styles.welcomeRow}>
        <View style={styles.welcomeDot} />
        <Text maxFontSizeMultiplier={1.2} style={styles.hello}>
          {item.word}
        </Text>
      </Animated.View>
    </View>
  );
}

/* ------------------------------------------------------------ screen ---- */

/**
 * The first screen a signed-out person sees: photos of people together,
 * a welcome and the two ways in. Reduce Motion keeps the photo still.
 */
export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();

  const open = (path: string) => WebBrowser.openBrowserAsync(`${WEB}${path}`).catch(() => undefined);
  const rise = (delay: number) => (reduced ? undefined : FadeInDown.delay(delay).duration(650).easing(EASE_OUT));

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) + 6 }]}>
      {/* The photos run down behind the headline and melt into black behind the buttons. */}
      <Animated.View entering={reduced ? undefined : FadeIn.duration(1200)} style={styles.photos}>
        <Slideshow reduced={reduced} />
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Animated.View entering={reduced ? undefined : FadeIn.duration(900)} style={[styles.brand, { paddingTop: insets.top + 6 }]}>
          <View style={styles.brandPill}>
            <BrandMark size={30} />
          </View>
        </Animated.View>
      </View>

      <View>
        <View style={styles.bottom}>
          <Animated.View entering={rise(300)}>
            <Welcomes reduced={reduced} />
          </Animated.View>
          <Animated.View entering={rise(500)}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={styles.headline}>
              pull up{"\n"}a <Text style={[styles.headline, { color: ORANGE }]}>seat.</Text>
            </Text>
          </Animated.View>
          <Animated.View entering={rise(700)}>
            <Text maxFontSizeMultiplier={1.3} style={styles.sub}>
              Your people, your topics, real conversations. Ask, vote, talk live.
            </Text>
          </Animated.View>

          <Animated.View entering={rise(900)} style={styles.buttons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Join the conversation"
              onPress={() => router.push("/sign-up")}
              style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={1.2} style={[styles.buttonLabel, { color: "#000000" }]}>
                join the conversation
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="I already have an account"
              onPress={() => router.push("/sign-in")}
              style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={1.2} style={styles.buttonLabel}>
                i already have an account
              </Text>
            </Pressable>
          </Animated.View>

          <Animated.View entering={rise(1050)}>
            <Text style={styles.legal}>
              By continuing, you agree to our{" "}
              <Text style={styles.link} onPress={() => open("/terms")}>
                Terms
              </Text>{" "}
              and acknowledge that you&apos;ve read our{" "}
              <Text style={styles.link} onPress={() => open("/privacy")}>
                Privacy Policy
              </Text>
              .
            </Text>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000", overflow: "hidden" },

  // Runs a little under the words so the photo melts into the black.
  photos: { position: "absolute", top: 0, left: 0, right: 0, height: "86%", overflow: "hidden" },

  brand: { alignItems: "center" },
  brandPill: {
    paddingHorizontal: 18,
    paddingBottom: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.72)",
    borderWidth: 1,
    borderColor: "#262626",
  },

  bottom: { paddingHorizontal: 22, gap: 10 },
  // A fixed-height slot so the headline never jumps as words change.
  welcomeSlot: { height: 26, justifyContent: "center" },
  welcomeRow: { position: "absolute", left: 0, flexDirection: "row", alignItems: "center", gap: 8 },
  welcomeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  hello: { color: "#FFB48A", fontFamily: "TitanOne", fontSize: 18, lineHeight: 24 },
  headline: {
    color: "#FFFFFF",
    fontFamily: "TitanOne",
    fontSize: 46,
    // Room above the caps: a tight line box clips Titan One on iOS.
    lineHeight: 54,
    paddingTop: 4,
  },
  sub: { color: "#D9D9D9", fontSize: 17, lineHeight: 24, maxWidth: 330 },
  buttons: { gap: 10, marginTop: 12 },
  button: { height: 56, alignItems: "center", justifyContent: "center", borderRadius: 999 },
  primary: { backgroundColor: "#FFFFFF" },
  secondary: { backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  buttonLabel: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 18, lineHeight: 23 },
  legal: { marginTop: 6, color: "#6B6B6B", fontSize: 12, lineHeight: 17, textAlign: "center" },
  link: { color: "#BDBDBD", textDecorationLine: "underline" },
});
