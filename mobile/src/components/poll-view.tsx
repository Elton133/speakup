import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { useVote } from "@/api/posts";
import type { ApiPost } from "@/api/types";
import { formatCount } from "@/lib/format";

const ORANGE = "#EC5800";
const LETTERS = ["A", "B", "C", "D"];

/** "ends in 2 days", "ends in 5 hours", or null when it's open-ended. */
function timeLeft(endsAt: string | null, now: number) {
  if (!endsAt) return null;
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return "final results";
  const h = Math.round(ms / 3_600_000);
  if (h < 1) return "ends in under an hour";
  if (h < 48) return `ends in ${h} ${h === 1 ? "hour" : "hours"}`;
  const d = Math.round(h / 24);
  return `ends in ${d} days`;
}

/** One option's result bar: grows to its share once results show. */
function Fill({ share, mine, show, index }: { share: number; mine: boolean; show: boolean; index: number }) {
  const reduced = useReducedMotion();
  const w = useSharedValue(show ? share : 0);
  useEffect(() => {
    const to = show ? share : 0;
    w.set(reduced ? to : withDelay(index * 70, withTiming(to, { duration: 650, easing: Easing.out(Easing.cubic) })));
  }, [show, share, reduced, index, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.get()}%` }));
  return <Animated.View pointerEvents="none" style={[styles.fill, { backgroundColor: mine ? ORANGE : "rgba(255,255,255,0.16)" }, style]} />;
}

/**
 * A poll you can vote on: tap an option and the results grow in, yours in
 * orange, the leader crowned. Closed polls just show the results.
 */
export function PollView({ post }: { post: ApiPost }) {
  const vote = useVote();
  // The moment the poll was opened; enough to tell open from closed.
  const [now] = useState(() => Date.now());
  const poll = post.poll!;
  const voted = post.viewer?.votedOptionId ?? null;
  const ended = Boolean(poll.endsAt && new Date(poll.endsAt).getTime() <= now);
  const show = Boolean(voted) || ended;
  const total = poll.options.reduce((sum, o) => sum + o.votes, 0);
  const top = Math.max(0, ...poll.options.map((o) => o.votes));
  const left = timeLeft(poll.endsAt, now);

  return (
    <View style={styles.wrap}>
      {poll.options.map((option, i) => {
        const share = total ? Math.round((option.votes / total) * 100) : 0;
        const mine = voted === option.id;
        const leading = show && total > 0 && option.votes === top;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityLabel={`${option.text}${show ? `, ${share}%` : ""}${mine ? ", your vote" : ""}`}
            accessibilityState={{ selected: mine, disabled: show }}
            disabled={show || vote.isPending}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
              vote.mutate({ postId: post.id, optionId: option.id });
            }}
            style={({ pressed }) => [styles.option, mine && styles.optionMine, pressed && { transform: [{ scale: 0.98 }] }]}
          >
            <Fill share={share} mine={mine} show={show} index={i} />
            <View style={[styles.letter, mine && { backgroundColor: "#FFFFFF" }]}>
              {mine ? (
                <Icon icon={CheckmarkCircle02Icon} size={16} color={ORANGE} strokeWidth={2.2} />
              ) : (
                <Text maxFontSizeMultiplier={1} style={styles.letterText}>
                  {LETTERS[i]}
                </Text>
              )}
            </View>
            <Text numberOfLines={2} style={[styles.text, leading && { fontWeight: "800" }]}>
              {option.text}
              {leading ? "  👑" : ""}
            </Text>
            {show ? <Text style={styles.share}>{share}%</Text> : null}
          </Pressable>
        );
      })}
      <Text style={styles.footer}>
        {show ? `${voted ? "you voted · " : ""}${formatCount(total)} ${total === 1 ? "vote" : "votes"}` : "tap an option to vote"}
        {left && !ended ? ` · ${left}` : ended ? " · final results" : ""}
      </Text>
    </View>
  );
}

/** The compact version for feed tiles: options with letters, and result bars once you've voted. */
export function PollPreview({ post, color }: { post: ApiPost; color: string }) {
  const poll = post.poll!;
  const voted = post.viewer?.votedOptionId ?? null;
  const total = poll.options.reduce((sum, o) => sum + o.votes, 0);
  return (
    <View style={{ gap: 5 }}>
      {poll.options.map((option, i) => {
        const share = total ? Math.round((option.votes / total) * 100) : 0;
        const mine = voted === option.id;
        return (
          <View key={option.id} style={styles.mini}>
            {voted ? <View style={[styles.miniFill, { width: `${share}%`, backgroundColor: mine ? ORANGE : "rgba(255,255,255,0.18)" }]} /> : null}
            <Text maxFontSizeMultiplier={1} style={[styles.miniLetter, { color }]}>
              {LETTERS[i]}
            </Text>
            <Text numberOfLines={1} style={[styles.miniText, { color }]}>
              {option.text}
            </Text>
            {voted ? <Text style={[styles.miniShare, { color }]}>{share}%</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  option: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 18,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  optionMine: { borderColor: ORANGE },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  letter: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.14)" },
  letterText: { color: "#FFFFFF", fontSize: 14, fontFamily: "TitanOne", lineHeight: 18 },
  text: { flex: 1, color: "#FFFFFF", fontSize: 16, fontWeight: "600", lineHeight: 21 },
  share: { color: "#FFFFFF", fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },
  footer: { color: "rgba(255,255,255,0.7)", fontSize: 13, fontWeight: "600", marginTop: 2 },
  mini: { height: 26, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, borderRadius: 13, overflow: "hidden", backgroundColor: "rgba(0,0,0,0.25)" },
  miniFill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  miniLetter: { fontSize: 11, fontFamily: "TitanOne", lineHeight: 14, opacity: 0.85 },
  miniText: { flex: 1, fontSize: 12, fontWeight: "600" },
  miniShare: { fontSize: 11, fontWeight: "800" },
});
