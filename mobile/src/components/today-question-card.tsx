import { router } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar } from "@/components/pin-ui";
import { flattenAnswers, useAnswers, useTodayQuestion } from "@/api/daily";
import { formatCount } from "@/lib/format";
import { pin, pinRadius } from "@/theme/pin";

const ORANGE = "#EC5800";
const BG = "#15112A";

/** A softly breathing dot: "this is live, today". Still under Reduce Motion. */
function LiveDot() {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    pulse.set(
      withRepeat(
        withSequence(withTiming(1, { duration: 900 }), withTiming(0, { duration: 900 })),
        -1,
      ),
    );
  }, [pulse, reduced]);
  const halo = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - pulse.get()),
    transform: [{ scale: 1 + pulse.get() * 1.4 }],
  }));
  return (
    <View style={styles.dotBox}>
      <Animated.View style={[styles.dotHalo, halo]} />
      <View style={styles.dot} />
    </View>
  );
}

/**
 * Today's question, for the top of Home. Deep violet with a warm glow so it
 * never reads as one of the post tiles around it.
 */
export function TodayQuestionCard({ width }: { width: number }) {
  const reduced = useReducedMotion();
  const today = useTodayQuestion();
  const question = today.data?.question;
  const answered = Boolean(today.data?.myAnswer);
  const answers = useAnswers(question?.id);
  const faces = flattenAnswers(answers.data)
    .filter((a, i, all) => all.findIndex((b) => b.author.id === a.author.id) === i)
    .slice(0, 3);

  if (today.isError) return null;

  if (!question) {
    return <View style={[styles.card, { width, opacity: 0.6 }]} accessibilityLabel="Loading today's question" />;
  }

  const count = question.answerCount;
  const countLabel = `${formatCount(count)} ${count === 1 ? "answer" : "answers"}`;
  const action = answered ? "See answers" : "Answer";

  return (
    <Animated.View entering={reduced ? undefined : FadeInUp.duration(480).springify().damping(18)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Today's question: ${question.text}. ${countLabel}`}
        accessibilityHint={answered ? "Shows everyone's answers" : "Opens the question to answer it"}
        onPress={() =>
          router.push({ pathname: "/question/[id]", params: { id: question.id } })
        }
        style={({ pressed }) => [styles.card, { width, opacity: pressed ? 0.88 : 1 }]}
      >
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <RadialGradient id="tq-glow" cx="100%" cy="0%" r="90%">
              <Stop offset="0" stopColor={ORANGE} stopOpacity={0.42} />
              <Stop offset="0.55" stopColor="#7A3BCB" stopOpacity={0.18} />
              <Stop offset="1" stopColor={BG} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="tq-low" cx="0%" cy="100%" r="70%">
              <Stop offset="0" stopColor="#4B3BCB" stopOpacity={0.35} />
              <Stop offset="1" stopColor={BG} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#tq-low)" />
          <Rect width="100%" height="100%" fill="url(#tq-glow)" />
        </Svg>

        <View style={styles.label}>
          <LiveDot />
          <Text style={styles.labelText}>Today&apos;s question</Text>
        </View>

        <Text numberOfLines={6} style={styles.question}>
          {question.text}
        </Text>

        <View style={{ gap: 12 }}>
          <View style={styles.meta}>
            {faces.length ? (
              <View style={styles.faces}>
                {faces.map((a, i) => (
                  <View key={a.id} style={[styles.face, i > 0 && { marginLeft: -8 }]}>
                    <PinAvatar
                      name={a.author.displayName}
                      color={a.author.avatarColor}
                      url={a.author.avatarUrl}
                      size={22}
                    />
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={styles.count}>{count ? countLabel : "Be the first"}</Text>
          </View>
          <View style={[styles.pill, answered && styles.pillQuiet]}>
            <Text style={styles.pillText}>{action}</Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 240,
    padding: 16,
    gap: 14,
    justifyContent: "space-between",
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: BG,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
  },
  label: { flexDirection: "row", alignItems: "center", gap: 8 },
  dotBox: { width: 8, height: 8, alignItems: "center", justifyContent: "center" },
  dotHalo: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: ORANGE,
    boxShadow: "0 0 6px #EC5800",
  },
  labelText: { color: "#FFB48A", fontSize: 12, fontWeight: "600" },
  question: { color: pin.text, fontSize: 20, lineHeight: 26, fontWeight: "600", letterSpacing: -0.2 },
  meta: { flexDirection: "row", alignItems: "center", gap: 8 },
  faces: { flexDirection: "row" },
  face: { borderRadius: 13, borderWidth: 2, borderColor: BG },
  count: { color: "rgba(255,255,255,0.72)", fontSize: 12, fontWeight: "500" },
  pill: {
    alignSelf: "flex-start",
    height: 34,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: 17,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  pillQuiet: { backgroundColor: "rgba(255,255,255,0.14)" },
  pillText: { color: pin.text, fontSize: 14, fontWeight: "600" },
});
