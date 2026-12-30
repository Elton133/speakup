import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { AppTextInput } from "@/components/app-text-input";
import { LikeHeart } from "@/components/like-heart";
import { PinAvatar } from "@/components/pin-ui";
import { Icon } from "@/components/icon";
import { goBack } from "@/lib/navigation";
import { cardFor } from "@/theme/cards";
import { fieldBox } from "@/theme/field";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { ErrorState } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import {
  ANSWER_MAX,
  flattenAnswers,
  useAnswerQuestion,
  useAnswers,
  useTodayQuestion,
  useToggleAnswerLike,
  type DailyAnswer,
} from "@/api/daily";
import { formatCount, relativeTime } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/* --------------------------------------------------------------- parts ---- */

function TopBar() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
        <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={2} />
      </Pressable>
      <Text style={styles.barTitle}>today&apos;s question</Text>
      <View style={{ width: 42 }} />
    </View>
  );
}

function AnswerRow({
  answer,
  mine,
  index,
  animate,
}: {
  answer: DailyAnswer;
  mine?: boolean;
  index: number;
  animate: boolean;
}) {
  const like = useToggleAnswerLike();
  const name = answer.author.displayName;
  const entering = animate
    ? mine
      ? ZoomIn.springify().damping(26)
      : FadeInDown.delay(120 + Math.min(index, 8) * 60).duration(360)
    : undefined;
  return (
    <Animated.View entering={entering} style={[styles.answer, mine && styles.answerMine]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}'s profile`}
        onPress={() => router.push({ pathname: "/member/[id]", params: { id: answer.author.id } })}
      >
        <PinAvatar
          name={name}
          color={answer.author.avatarColor}
          url={answer.author.avatarUrl}
          size={36}
        />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.answerMeta}>
          <Text numberOfLines={1} style={styles.answerName}>
            {name}
          </Text>
          {mine ? (
            <View style={styles.youBadge}>
              <Text style={styles.youText}>you</Text>
            </View>
          ) : null}
          <Text style={styles.muted}>{relativeTime(answer.createdAt)}</Text>
        </View>
        <Text selectable style={styles.answerBody}>
          {answer.body}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={answer.viewerLiked ? "Unlike answer" : "Like answer"}
        accessibilityState={{ selected: answer.viewerLiked }}
        hitSlop={10}
        onPress={() => like.mutate({ answerId: answer.id, on: !answer.viewerLiked })}
        style={styles.likeBox}
      >
        <LikeHeart liked={answer.viewerLiked} size={20} color={pin.muted} />
        {answer.likes ? <Text style={styles.likeCount}>{formatCount(answer.likes)}</Text> : null}
      </Pressable>
    </Animated.View>
  );
}

/** Real answers behind frosted glass, with an honest way past it. */
function LockedPreview({ answers, onSkip }: { answers: DailyAnswer[]; onSkip: () => void }) {
  return (
    <View style={styles.locked}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {answers.slice(0, 3).map((a, i) => (
          <AnswerRow key={a.id} answer={a} index={i} animate={false} />
        ))}
      </View>
      <BlurView
        intensity={28}
        tint="dark"
        blurMethod="dimezisBlurView"
        style={[StyleSheet.absoluteFill, styles.lockedVeil]}
      >
        <Text style={styles.lockedTitle}>answer to see what everyone said 👀</Text>
        <Text style={styles.lockedDetail}>
          Your take first, so theirs don&apos;t shape it. Then it all opens up.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip and look at the answers"
          hitSlop={8}
          onPress={onSkip}
          style={({ pressed }) => [styles.skip, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.skipText}>skip and look</Text>
        </Pressable>
      </BlurView>
    </View>
  );
}

/* -------------------------------------------------------------- screen ---- */

/**
 * Today's question. The route id is either the question's id or the alias
 * "today"; either way this loads `GET /daily/question`, because only today's
 * question is open.
 */
export default function QuestionScreen() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const toast = useToast();

  const today = useTodayQuestion();
  const question = today.data?.question;
  const myAnswer = today.data?.myAnswer ?? null;
  const answers = useAnswers(question?.id);
  const answer = useAnswerQuestion();

  const [draft, setDraft] = useState("");
  const [skipped, setSkipped] = useState(false);
  // Animate the list in only when it opens in front of you, not on every visit.
  const [revealedNow, setRevealedNow] = useState(false);

  const revealed = Boolean(myAnswer) || skipped;
  const others = useMemo(
    () => flattenAnswers(answers.data).filter((a) => a.id !== myAnswer?.id),
    [answers.data, myAnswer?.id],
  );
  const animate = revealedNow && !reduced;

  function submit() {
    const body = draft.trim();
    if (!question || !body || answer.isPending) return;
    answer.mutate(
      { questionId: question.id, body },
      {
        onSuccess: () => {
          setDraft("");
          setRevealedNow(true);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => undefined,
          );
        },
        onError: (error) =>
          toast({ title: "Answer not shared", detail: errorText(error), tone: "error" }),
      },
    );
  }

  if (today.isError) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <TopBar />
        <ErrorState error={today.error} onRetry={() => today.refetch()} />
      </View>
    );
  }

  if (!question) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <TopBar />
        <ActivityIndicator color={pin.muted} style={{ marginTop: 48 }} />
      </View>
    );
  }

  const count = question.answerCount;
  const faces = others.filter((a, i, all) => all.findIndex((b) => b.author.id === a.author.id) === i).slice(0, 4);
  const remaining = ANSWER_MAX - draft.length;

  const header = (
    <View style={{ gap: 24, paddingBottom: 8 }}>
      {/* The question, big, on one of the Forooms cards. */}
      <Animated.View entering={reduced ? undefined : FadeInDown.duration(380)} style={styles.hero}>
        <Image source={cardFor({ id: question.id }).image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.heroWash]} />
        <View style={styles.heroLabel}>
          <View style={styles.dot} />
          <Text style={styles.heroLabelText}>
            {count ? `${formatCount(count)} ${count === 1 ? "answer" : "answers"} so far` : "be the first to answer"}
          </Text>
        </View>
        <Text selectable maxFontSizeMultiplier={1.3} style={styles.questionText}>
          {question.text}
        </Text>
        {faces.length ? (
          <View style={styles.heroFaces}>
            {faces.map((a, i) => (
              <View key={a.id} style={[styles.heroFace, i > 0 && { marginLeft: -10 }]}>
                <PinAvatar name={a.author.displayName} color={a.author.avatarColor} url={a.author.avatarUrl} size={28} />
              </View>
            ))}
            <Text style={styles.heroFacesText}>{myAnswer ? "you're in the conversation" : "are in the conversation"}</Text>
          </View>
        ) : null}
      </Animated.View>

      {myAnswer ? null : (
        <View style={{ gap: 12 }}>
          <View style={styles.inputBox}>
            <AppTextInput
              multiline
              autoCapitalize="sentences"
              accessibilityLabel="Your answer"
              value={draft}
              onChangeText={setDraft}
              maxLength={ANSWER_MAX}
              placeholder="say it plainly. a sentence or two is plenty."
              placeholderTextColor={pin.muted}
              selectionColor={ORANGE}
              keyboardAppearance="dark"
              style={styles.input}
            />
            <Text style={[styles.counter, remaining < 20 && { color: ORANGE }]}>{remaining}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share answer"
            accessibilityState={{ disabled: !draft.trim() || answer.isPending }}
            disabled={!draft.trim() || answer.isPending}
            onPress={submit}
            style={({ pressed }) => [
              styles.primary,
              (!draft.trim() || answer.isPending) && { opacity: 0.45 },
              pressed && { opacity: 0.8 },
            ]}
          >
            {answer.isPending ? (
              <ActivityIndicator color={pin.text} />
            ) : (
              <Text style={styles.primaryLabel}>share my answer</Text>
            )}
          </Pressable>
        </View>
      )}

      {revealed ? (
        <Animated.Text
          entering={animate ? FadeIn.duration(300) : undefined}
          accessibilityRole="header"
          style={styles.section}
        >
          {myAnswer ? "what everyone said" : "answers so far"}
        </Animated.Text>
      ) : answers.data ? (
        <LockedPreview
          answers={others}
          onSkip={() => {
            Haptics.selectionAsync().catch(() => undefined);
            setSkipped(true);
            setRevealedNow(true);
          }}
        />
      ) : (
        <ActivityIndicator color={pin.muted} />
      )}

      {myAnswer ? <AnswerRow answer={myAnswer} mine index={0} animate={animate} /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <TopBar />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <FlatList
          data={revealed ? others : []}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <AnswerRow answer={item} index={index + 1} animate={animate} />
          )}
          ListHeaderComponent={header}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (revealed && answers.hasNextPage && !answers.isFetchingNextPage) {
              answers.fetchNextPage();
            }
          }}
          ListEmptyComponent={
            revealed && answers.data && !myAnswer ? (
              <Text style={[styles.muted, { paddingTop: 12 }]}>
                No answers yet. Yours could be the first.
              </Text>
            ) : null
          }
          ListFooterComponent={
            answers.isFetchingNextPage ? (
              <ActivityIndicator color={pin.muted} style={{ marginTop: 16 }} />
            ) : null
          }
        />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  barTitle: { color: pin.text, fontSize: 19, fontFamily: "TitanOne", lineHeight: 25 },
  hero: { marginTop: 8, minHeight: 260, padding: 20, gap: 14, justifyContent: "space-between", borderRadius: 28, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#121212" },
  heroWash: { backgroundColor: "rgba(0,0,0,0.32)" },
  heroLabel: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.35)" },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: ORANGE },
  heroLabelText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  questionText: { color: "#FFFFFF", fontSize: 30, lineHeight: 37, fontFamily: "TitanOne", textShadowColor: "rgba(0,0,0,0.35)", textShadowRadius: 10, textShadowOffset: { width: 0, height: 1 } },
  heroFaces: { flexDirection: "row", alignItems: "center" },
  heroFace: { borderRadius: 16, borderWidth: 2, borderColor: "#000000" },
  heroFacesText: { color: "rgba(255,255,255,0.9)", fontSize: 13, fontWeight: "700", marginLeft: 8 },
  inputBox: { ...fieldBox, minHeight: 130, paddingVertical: 14, flexDirection: "column", alignItems: "stretch" },
  input: { flex: 1, minHeight: 80, color: pin.text, fontSize: 17, lineHeight: 24, textAlignVertical: "top", padding: 0, fontFamily: "GoogleSansFlex" },
  counter: { alignSelf: "flex-end", color: pin.muted, fontSize: 12 },
  primary: { height: 52, alignItems: "center", justifyContent: "center", borderRadius: 26, backgroundColor: ORANGE },
  primaryLabel: { color: "#FFFFFF", fontSize: 18, fontFamily: "TitanOne", lineHeight: 23 },
  section: { color: pin.text, fontSize: 20, fontFamily: "TitanOne", lineHeight: 26 },
  answer: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14, marginBottom: 8, borderRadius: 20, borderCurve: "continuous", backgroundColor: "#121212" },
  answerMine: { backgroundColor: "rgba(236,88,0,0.1)", borderWidth: 1, borderColor: "rgba(236,88,0,0.45)" },
  answerMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
  answerName: { flexShrink: 1, color: pin.text, fontSize: 15, fontWeight: "600" },
  youBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: ORANGE,
  },
  youText: { color: pin.text, fontSize: 11, fontWeight: "600" },
  answerBody: { color: pin.text, fontSize: 15, lineHeight: 22 },
  muted: { color: pin.muted, fontSize: 13 },
  likeBox: { alignItems: "center", gap: 2, paddingTop: 2, minWidth: 28 },
  likeCount: { color: pin.muted, fontSize: 12 },
  locked: { borderRadius: 22, borderCurve: "continuous", overflow: "hidden", minHeight: 220 },
  lockedVeil: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 24,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  lockedTitle: { color: pin.text, fontSize: 18, fontFamily: "TitanOne", lineHeight: 24, textAlign: "center" },
  lockedDetail: { color: pin.muted, fontSize: 14, lineHeight: 20, textAlign: "center" },
  skip: {
    marginTop: 8,
    height: 36,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: "#FFFFFF",
  },
  skipText: { color: "#000000", fontSize: 14, fontWeight: "700" },
});
