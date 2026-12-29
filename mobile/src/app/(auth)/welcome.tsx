import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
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
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { EASE_OUT } from "@/theme/motion";

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";
const ORANGE = "#EC5800";
// People together (Unsplash, free to use). Bundled, so the first screen never
// waits on the network. Each is ~150–220 KB.
/* eslint-disable @typescript-eslint/no-require-imports */
const PHOTOS = [
  require("@/assets/images/welcome-bg.jpg"), // friends arm in arm at sunset
  require("@/assets/images/welcome-2.jpg"), // friends by the sea
  require("@/assets/images/welcome-3.jpg"), // laughing on a bench
  require("@/assets/images/welcome-4.jpg"), // a joke over a laptop
];
/* eslint-enable @typescript-eslint/no-require-imports */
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
 * The backdrop: one photo at a time, each drifting slowly closer, crossfading
 * into the next. Reduce Motion keeps the first photo, still.
 */
function Slideshow({ reduced }: { reduced: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % PHOTOS.length), PHOTO_EVERY);
    return () => clearInterval(timer);
  }, [reduced]);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View
        key={index}
        entering={reduced || index === 0 ? undefined : PHOTO_IN}
        exiting={reduced ? undefined : PHOTO_OUT}
        style={StyleSheet.absoluteFill}
      >
        <Slide source={PHOTOS[index]} reduced={reduced} />
      </Animated.View>
    </View>
  );
}

/** One photo with a slow push-in that lasts past the crossfade. */
function Slide({ source, reduced }: { source: number; reduced: boolean }) {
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

/**
 * "Welcome", in Ghana's languages first, then from further away. The
 * language is noted here for whoever edits the list; only the word is shown.
 */
const WELCOMES = [
  { word: "Akwaaba", lang: "Twi" },
  { word: "Woezɔ", lang: "Ewe" },
  { word: "Barka da zuwa", lang: "Hausa" },
  { word: "Maraaba", lang: "Dagbani" },
  { word: "Karibu", lang: "Swahili" },
  { word: "Ẹ kú àbọ̀", lang: "Yoruba" },
  { word: "Nnọọ", lang: "Igbo" },
  { word: "Bienvenue", lang: "French" },
  { word: "Bem-vindo", lang: "Portuguese" },
  { word: "Welcome", lang: "English" },
] as const;
const WELCOME_EVERY = 3200;

// A short, soft drift: the word rises 8px as it fades in, and the outgoing
// one lifts away a little faster, so the two cross over rather than queue.
const WELCOME_IN = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 8 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.bezier(0.22, 1, 0.36, 1) },
}).duration(900);
const WELCOME_OUT = new Keyframe({
  0: { opacity: 1, transform: [{ translateY: 0 }] },
  100: { opacity: 0, transform: [{ translateY: -8 }], easing: Easing.bezier(0.64, 0, 0.78, 0) },
}).duration(550);

/**
 * Cycles through WELCOMES: the old word slides up and fades out as the next
 * rises in. Screen readers hear one steady "Welcome" instead of a ticker, and
 * Reduce Motion keeps "Akwaaba" still.
 */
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
      <Animated.View
        key={item.word}
        entering={reduced ? undefined : WELCOME_IN}
        exiting={reduced ? undefined : WELCOME_OUT}
        style={styles.welcomeRow}
      >
        <Text style={styles.hello}>{item.word}</Text>
      </Animated.View>
    </View>
  );
}

/**
 * The first screen a signed-out person sees: a warm photo of people together,
 * a welcome and the two ways in. The photo drifts in slowly; Reduce Motion keeps it still.
 */
export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();


  const open = (path: string) => WebBrowser.openBrowserAsync(`${WEB}${path}`).catch(() => undefined);
  const rise = (delay: number) => (reduced ? undefined : FadeInDown.delay(delay).duration(650).easing(EASE_OUT));

  return (
    <View style={styles.screen}>
      <Slideshow reduced={reduced} />

      {/* Warm shade: dark at the top for the wordmark, a glow of sunset
          orange through the middle, near-black at the bottom for the words
          and buttons. */}
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#120A05" stopOpacity="0.78" />
            <Stop offset="0.3" stopColor="#1A0C04" stopOpacity="0.25" />
            <Stop offset="0.55" stopColor="#0B0705" stopOpacity="0.55" />
            <Stop offset="0.75" stopColor="#050403" stopOpacity="0.92" />
            <Stop offset="1" stopColor="#000000" stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id="glow" cx="50%" cy="42%" r="60%">
            <Stop offset="0" stopColor={ORANGE} stopOpacity="0.32" />
            <Stop offset="1" stopColor={ORANGE} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#shade)" />
        <Rect width="100%" height="100%" fill="url(#glow)" />
      </Svg>

      <View style={[styles.content, { paddingTop: insets.top + 28, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Animated.View entering={reduced ? undefined : FadeIn.duration(900)} style={{ alignItems: "center" }}>
          <Text style={styles.maker}>A PRODUCT OF SPEAKUP</Text>
          <BrandMark size={64} />
        </Animated.View>

        <View style={{ gap: 28 }}>
          <View style={styles.pitch}>
            <Animated.View entering={rise(400)}>
              <Welcomes reduced={reduced} />
            </Animated.View>
            <Animated.View entering={rise(650)}>
              <Text maxFontSizeMultiplier={1.25} style={styles.line}>
                Pull up a <Text style={[styles.line, { color: ORANGE }]}>seat.</Text>
              </Text>
            </Animated.View>
            <Animated.View entering={rise(900)}>
              <Text maxFontSizeMultiplier={1.3} style={styles.sub}>
                Your people, your topics, real conversations.
              </Text>
            </Animated.View>
          </View>

          <Animated.View entering={rise(1150)} style={styles.bottom}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/sign-up")}
              style={({ pressed }) => [styles.button, { backgroundColor: ORANGE }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
            >
              <Text style={styles.buttonLabel}>Join the conversation</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/sign-in")}
              style={({ pressed }) => [styles.button, styles.secondary, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
            >
              <Text style={styles.buttonLabel}>I already have an account</Text>
            </Pressable>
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
  content: { flex: 1, paddingHorizontal: 24, justifyContent: "space-between" },
  maker: { color: "#FFB48A", fontSize: 11, fontWeight: "700", letterSpacing: 2.4, marginBottom: 6 },
  pitch: { gap: 8 },
  // A fixed-height slot so the headline below never jumps as words change.
  welcomeSlot: { height: 24, justifyContent: "center" },
  welcomeRow: { position: "absolute", left: 0 },
  hello: { color: "#FFB48A", fontSize: 18, fontWeight: "700", letterSpacing: 0.4 },
  line: {
    color: "#FFFFFF",
    // Titan One, the wordmark's face: rounded and friendly at headline size.
    fontFamily: "TitanOne",
    fontSize: 42,
    lineHeight: 50,
    fontWeight: "400",
    letterSpacing: 0.2,
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowRadius: 12,
  },
  sub: { color: "#E7DDD5", fontSize: 18, lineHeight: 25, maxWidth: 320 },
  bottom: { gap: 10 },
  button: { height: 54, alignItems: "center", justifyContent: "center", borderRadius: 999 },
  secondary: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.28)",
  },
  buttonLabel: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  legal: { marginTop: 8, color: "#9A9189", fontSize: 12, lineHeight: 17, textAlign: "center" },
  link: { color: "#E6E6E6", textDecorationLine: "underline" },
});
