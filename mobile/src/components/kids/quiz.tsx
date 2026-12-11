import { Tick02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { KidsQuiz } from "@/api/ages";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { FinishCard } from "./finish";
import { Glim, type GlimMood } from "./glim";
import { Confetti, KidButton, KidsBackground, KidsClose, SegmentBars } from "./kids-ui";
import { buzz, kids, kidsColors, kidsPalette } from "./kids-theme";

type TileState = "idle" | "right" | "wrong";

function AnswerTile({
  text,
  index,
  state,
  shake,
  locked,
  onPress,
}: {
  text: string;
  index: number;
  state: TileState;
  /** Bumped to wiggle this tile again. */
  shake: number;
  locked: boolean;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const s = useSharedValue(1);
  useEffect(() => {
    if (shake === 0 || reduced) return;
    x.set(
      withSequence(
        withTiming(-12, { duration: 60 }),
        withTiming(12, { duration: 70 }),
        withTiming(-8, { duration: 70 }),
        withTiming(8, { duration: 70 }),
        withTiming(0, { duration: 60 }),
      ),
    );
  }, [shake, reduced, x]);
  useEffect(() => {
    if (state === "right" && !reduced) {
      s.set(withSequence(withTiming(1.08, { duration: 140 }), withSpring(1, { damping: 6, stiffness: 220 })));
    }
  }, [state, reduced, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { scale: s.get() }] }));
  const c = kidsColors[kidsPalette[(index * 2 + 1) % kidsPalette.length]];
  const bg = state === "right" ? kids.good : state === "wrong" ? "rgba(255,255,255,0.08)" : c.bg;
  const fg = state === "right" ? kids.ink : state === "wrong" ? kids.muted : c.fg;
  return (
    <Animated.View entering={FadeInDown.delay(120 + index * 110).springify().damping(13)} style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityState={{ disabled: locked || state === "wrong", selected: state === "right" }}
        accessibilityHint={state === "wrong" ? "Not this one. Try another." : undefined}
        disabled={locked || state === "wrong"}
        onPress={onPress}
        style={({ pressed }) => ({
          minHeight: 76,
          borderRadius: 26,
          paddingHorizontal: 20,
          paddingVertical: 14,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          backgroundColor: bg,
          borderBottomWidth: state === "wrong" ? 0 : 5,
          borderBottomColor: "rgba(0,0,0,0.22)",
          transform: [{ scale: pressed ? 0.96 : 1 }],
        })}
      >
        <Text style={{ flex: 1, color: fg, fontSize: 21, lineHeight: 27, fontWeight: "700" }}>{text}</Text>
        {state === "right" ? <Icon icon={Tick02Icon} size={30} color={kids.ink} strokeWidth={3} /> : null}
      </Pressable>
    </Animated.View>
  );
}

/**
 * A short quiz: big colourful answer tiles. Right → the tile bounces green,
 * confetti bursts and Glim cheers. Wrong → a gentle wiggle and "try again";
 * nothing scolds. Stars come from answers right on the first try, and nobody
 * finishes with none.
 */
export function QuizPlayer({ quiz, alreadyDone }: { quiz: KidsQuiz; alreadyDone: boolean }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState(0);
  const [wrong, setWrong] = useState<number[]>([]);
  const [right, setRight] = useState<number | null>(null);
  const [shakes, setShakes] = useState<Record<number, number>>({});
  const [firstTry, setFirstTry] = useState(0);
  const [fire, setFire] = useState(0);
  const [done, setDone] = useState(false);

  if (done) {
    const stars = Math.max(quiz.starsPerQuestion, firstTry * quiz.starsPerQuestion);
    return (
      <View style={{ flex: 1, backgroundColor: kids.bg }}>
        <KidsBackground />
        <FinishCard
          itemId={quiz.id}
          stars={stars}
          title={firstTry === quiz.questions.length ? "Perfect score!" : "Quiz complete!"}
          message={
            alreadyDone
              ? "You already did this quiz today. Great practice!"
              : `You got ${firstTry} of ${quiz.questions.length} on the first try.`
          }
          alreadyDone={alreadyDone}
        />
      </View>
    );
  }

  const question = quiz.questions[q];
  const solved = right !== null;
  const mood: GlimMood = solved ? "cheer" : wrong.length ? "wow" : "happy";

  function answer(i: number) {
    if (solved) return;
    if (i === question.correct) {
      buzz.win();
      setRight(i);
      setFire((n) => n + 1);
      if (wrong.length === 0) setFirstTry((n) => n + 1);
    } else {
      buzz.oops();
      setWrong((w) => [...w, i]);
      setShakes((s) => ({ ...s, [i]: (s[i] ?? 0) + 1 }));
    }
  }

  function next() {
    if (q + 1 >= quiz.questions.length) {
      setDone(true);
      return;
    }
    setQ(q + 1);
    setWrong([]);
    setRight(null);
    setShakes({});
  }

  return (
    <View style={{ flex: 1, backgroundColor: kids.bg }}>
      <KidsBackground />
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <SegmentBars count={quiz.questions.length} index={q} color={kidsColors[quiz.color].bg} />
        <KidsClose />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Glim size={84} mood={mood} />
          <Text style={{ flex: 1, color: kids.muted, fontSize: 17, fontWeight: "600" }}>
            Question {q + 1} of {quiz.questions.length}
          </Text>
        </View>
        <Animated.View key={`p${q}`} entering={FadeInUp.springify().damping(14)}>
          <Text accessibilityRole="header" style={{ color: kids.text, fontSize: 28, lineHeight: 35, fontWeight: "700" }}>
            {question.prompt}
          </Text>
        </Animated.View>
        <View key={`a${q}`} style={{ gap: 12 }}>
          {question.answers.map((a, i) => (
            <AnswerTile
              key={a}
              text={a}
              index={i}
              state={right === i ? "right" : wrong.includes(i) ? "wrong" : "idle"}
              shake={shakes[i] ?? 0}
              locked={solved}
              onPress={() => answer(i)}
            />
          ))}
        </View>
        {wrong.length > 0 && !solved ? (
          <Animated.Text
            key={`w${wrong.length}`}
            entering={FadeInDown}
            accessibilityLiveRegion="polite"
            style={{ color: "#FFE7A3", fontSize: 20, fontWeight: "700", textAlign: "center", fontFamily: "GoogleSansFlex Bold" }}
          >
            Not quite. Try again!
          </Animated.Text>
        ) : null}
        {solved ? (
          <Animated.View entering={FadeInDown.springify()} style={{ gap: 14 }}>
            <View style={{ borderRadius: 24, padding: 18, backgroundColor: "rgba(61,220,151,0.16)", borderWidth: 2, borderColor: kids.good }}>
              <Text accessibilityLiveRegion="polite" style={{ color: kids.text, fontSize: 19, lineHeight: 26, fontWeight: "600" }}>
                {question.why}
              </Text>
            </View>
            <KidButton
              label={q + 1 >= quiz.questions.length ? "See my stars" : "Next question"}
              color="sun"
              onPress={next}
            />
          </Animated.View>
        ) : null}
      </ScrollView>
      <Confetti fire={fire} />
    </View>
  );
}
