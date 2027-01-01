import {
  Alert02Icon,
  AlertCircleIcon,
  HeartbreakIcon,
  Knife01Icon,
  MoneyBag02Icon,
  MoreHorizontalIcon,
  SpamIcon,
  SquareLock02Icon,
  Tick02Icon,
  UserBlock01Icon,
  EyeClosedIcon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ACCENT, OptionList, type SheetOption } from "@/components/option-sheet";
import { PinSheet } from "@/components/pin-sheet";
import type { ApiPost } from "@/api/types";
import { report, type ReportTarget } from "@/api/account";
import { pin } from "@/theme/pin";

/** The same ten reasons as the post-actions route. Used for posts, comments, messages and accounts. */
const REASONS: SheetOption[] = [
  { key: "Spam", label: "Spam", description: "Misleading or repetitive posts", icon: SpamIcon },
  {
    key: "Scam",
    label: "Scam",
    description: "Fake offers, impersonation, misleading links",
    icon: MoneyBag02Icon,
  },
  {
    key: "Sexual content",
    label: "Sexual content",
    description: "Nudity or sexualised content, anything involving minors",
    icon: EyeClosedIcon,
  },
  {
    key: "Self-harm",
    label: "Self-harm",
    description: "Eating disorders, cutting, suicide",
    icon: HeartbreakIcon,
  },
  {
    key: "False information",
    label: "False information",
    description: "Misleading claims presented as fact",
    icon: AlertCircleIcon,
  },
  { key: "Hate", label: "Hate", description: "Prejudice, slurs, attacks on a group", icon: Alert02Icon },
  {
    key: "Harassment",
    label: "Harassment",
    description: "Insults, threats, bullying",
    icon: UserBlock01Icon,
  },
  {
    key: "Violence",
    label: "Violence",
    description: "Violent images or promotion of violence",
    icon: Knife01Icon,
  },
  {
    key: "Privacy",
    label: "Privacy",
    description: "Private photos or personal information",
    icon: SquareLock02Icon,
  },
  { key: "Other", label: "Other", description: "Something else", icon: MoreHorizontalIcon },
];

/**
 * Report a post without leaving the feed: pick a reason (one tap is the
 * submission, as on the post-actions route), then a short thank-you in the
 * same sheet.
 */
export function ReportSheet({
  post,
  target,
  visible,
  onClose,
}: {
  post: ApiPost | null;
  /** Something other than a post (a live room, a chat line); `noun` names it in the title. */
  target?: { type: ReportTarget; id: string; noun: string } | null;
  visible: boolean;
  onClose: () => void;
}) {
  const subject = target ?? (post ? { type: "post" as const, id: post.id, noun: "post" } : null);
  const { height } = useWindowDimensions();
  const [reason, setReason] = useState<string | null>(null);

  // Fresh every time it opens: reset once the closing slide has finished.
  useEffect(() => {
    if (!visible) {
      const timer = setTimeout(() => setReason(null), 300);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  return (
    <PinSheet
      visible={visible && Boolean(subject)}
      onClose={onClose}
      title={reason ? undefined : `Report ${subject?.noun ?? "post"}`}
    >
      {reason ? (
        <Thanks reason={reason} noun={subject?.noun ?? "post"} onDone={onClose} />
      ) : (
        <>
          <Text style={styles.lede}>Why are you reporting this? Only our team sees this.</Text>
          <ScrollView
            style={{ maxHeight: height * 0.58 }}
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8 }}
          >
            <OptionList
              options={REASONS}
              trailing="chevron"
              onSelect={(key) => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                  () => undefined,
                );
                setReason(key);
                // Sent in the background; the thank-you shows either way. A
                // failed report is retried once, then left to the next one.
                if (subject) {
                  const send = () => report({ targetType: subject.type, targetId: subject.id, reason: key });
                  send().catch(() => setTimeout(() => send().catch(() => undefined), 3000));
                }
              }}
            />
          </ScrollView>
        </>
      )}
    </PinSheet>
  );
}

function Thanks({ reason, noun, onDone }: { reason: string; noun: string; onDone: () => void }) {
  const reduced = useReducedMotion();
  const ring = useSharedValue(reduced ? 1 : 0);
  const check = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) return;
    ring.set(withSpring(1, { damping: 26, stiffness: 180 }));
    check.set(
      withDelay(
        160,
        withSequence(
          withTiming(1.25, { duration: 160 }),
          withSpring(1, { damping: 26, stiffness: 300 }),
        ),
      ),
    );
  }, [reduced, ring, check]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, ring.get() * 1.4),
    transform: [{ scale: 0.5 + ring.get() * 0.5 }],
  }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, check.get()),
    transform: [{ scale: check.get() }, { rotate: `${(1 - Math.min(1, check.get())) * -30}deg` }],
  }));

  return (
    <View style={styles.thanks} accessibilityLiveRegion="polite">
      <Animated.View style={[styles.circle, ringStyle]}>
        <Animated.View style={checkStyle}>
          <Icon icon={Tick02Icon} size={38} color="#FFFFFF" strokeWidth={2.4} />
        </Animated.View>
      </Animated.View>
      <Animated.View
        entering={reduced ? undefined : FadeInDown.delay(180).duration(360)}
        style={{ alignItems: "center", gap: 8 }}
      >
        <Text accessibilityRole="header" style={styles.thanksTitle}>
          Thanks for telling us
        </Text>
        <Text style={styles.thanksDetail}>
          We&apos;ll look at this {noun} for {reason.toLowerCase()}. You won&apos;t be named to
          the person {noun === "account" ? "you reported" : "who shared it"}.
        </Text>
      </Animated.View>
      <Animated.View entering={reduced ? undefined : FadeIn.delay(360).duration(300)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done"
          onPress={onDone}
          style={({ pressed }) => [styles.done, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.doneLabel}>Done</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  lede: {
    color: pin.muted,
    fontSize: 13,
    textAlign: "center",
    paddingHorizontal: 24,
    paddingBottom: 10,
  },
  thanks: { alignItems: "center", gap: 18, paddingTop: 36, paddingHorizontal: 28, paddingBottom: 8 },
  circle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ACCENT,
  },
  thanksTitle: { color: pin.text, fontSize: 20, fontWeight: "600", textAlign: "center" },
  thanksDetail: {
    color: pin.muted,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
  done: {
    minWidth: 160,
    height: 48,
    marginTop: 6,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  doneLabel: { color: pin.text, fontSize: 16, fontWeight: "600" },
});
