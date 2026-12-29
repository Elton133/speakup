import { Agreement01Icon, BulbIcon, PlusSignIcon, Sun03Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { GlassSurface } from "@/components/glass-surface";
import { Icon } from "@/components/icon";
import { REACTION_LABEL, REACTION_TYPES, reactionTotal, useReact } from "@/api/reactions";
import type { ApiPost, ReactionType } from "@/api/types";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

export const REACTION_ICON: Record<ReactionType, typeof Agreement01Icon> = {
  with_you: Agreement01Icon,
  helped: BulbIcon,
  needed: Sun03Icon,
};

const PICKER_HEIGHT = 64;
const PARTICLES = 7;

/* ------------------------------------------------------------ particles ---- */

function Particle({ index, burst }: { index: number; burst: SharedValue<number> }) {
  const angle = (index / PARTICLES) * Math.PI * 2 - Math.PI / 2;
  const distance = 26 + (index % 3) * 6;
  const size = index % 2 ? 5 : 7;
  const style = useAnimatedStyle(() => {
    const t = burst.get();
    return {
      opacity: t <= 0 || t >= 1 ? 0 : 1 - t,
      transform: [
        { translateX: Math.cos(angle) * distance * t },
        { translateY: Math.sin(angle) * distance * t },
        { scale: 1 - t * 0.6 },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: index % 3 === 0 ? "#FFD3B8" : ORANGE,
        },
        style,
      ]}
    />
  );
}

/* --------------------------------------------------------------- picker ---- */

function PickerOption({
  type,
  index,
  selected,
  onPick,
}: {
  type: ReactionType;
  index: number;
  selected: boolean;
  onPick: (type: ReactionType) => void;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const burst = useSharedValue(0);

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const press = () => {
    if (!selected && !reduced) {
      scale.set(
        withSequence(
          withTiming(0.7, { duration: 80 }),
          withSpring(1.1, { damping: 26, stiffness: 340, mass: 0.6 }),
          withSpring(1, { damping: 26, stiffness: 260 }),
        ),
      );
      burst.set(0);
      burst.set(withTiming(1, { duration: 520 }));
    }
    onPick(type);
  };

  return (
    <Animated.View
      entering={
        reduced
          ? undefined
          : FadeInDown.delay(40 + index * 55)
              .springify().damping(26)
              .damping(13)
              .stiffness(260)
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={selected ? `Remove "${REACTION_LABEL[type]}"` : REACTION_LABEL[type]}
        accessibilityState={{ selected }}
        onPress={press}
        style={[styles.option, selected && styles.optionSelected]}
      >
        <View style={styles.optionIcon}>
          {Array.from({ length: PARTICLES }, (_, i) => (
            <Particle key={i} index={i} burst={burst} />
          ))}
          <Animated.View style={iconStyle}>
            <Icon
              icon={REACTION_ICON[type]}
              size={24}
              color={selected ? ORANGE : pin.text}
              strokeWidth={1.8}
            />
          </Animated.View>
        </View>
        <Text style={[styles.optionLabel, selected && { color: ORANGE }]}>
          {REACTION_LABEL[type]}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

type Anchor = { x: number; y: number; width: number; height: number };

function Picker({ post, anchor, onClose }: { post: ApiPost; anchor: Anchor; onClose: () => void }) {
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const react = useReact();
  const mine = post.viewer?.reaction ?? null;
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rise = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) rise.set(withSpring(1, { damping: 26, stiffness: 240, mass: 0.7 }));
    return () => {
      if (closing.current) clearTimeout(closing.current);
    };
  }, [reduced, rise]);

  const pillStyle = useAnimatedStyle(() => {
    const t = rise.get();
    return {
      opacity: Math.min(1, t * 1.6),
      transform: [{ translateY: (1 - t) * 18 }, { scale: 0.85 + t * 0.15 }],
    };
  });

  // Above the action row when there's room, below it otherwise.
  const above = anchor.y - PICKER_HEIGHT - 8;
  const top = above > insets.top + 8 ? above : anchor.y + anchor.height + 8;
  const left = Math.max(8, Math.min(anchor.x + 6, screenWidth - 8 - 340));

  const pick = (type: ReactionType) => {
    if (mine === type) {
      Haptics.selectionAsync().catch(() => undefined);
      react.mutate({ post, type: null });
      onClose();
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    react.mutate({ post, type });
    // Let the burst play before the pill goes away.
    closing.current = setTimeout(onClose, reduced ? 150 : 460);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close reactions"
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      />
      <Animated.View
        accessibilityViewIsModal
        style={[styles.pickerWrap, { top, left, maxWidth: screenWidth - 16 }, pillStyle]}
      >
        <GlassSurface style={styles.picker}>
          <View style={styles.pickerRow}>
            {REACTION_TYPES.map((type, i) => (
              <PickerOption
                key={type}
                type={type}
                index={i}
                selected={mine === type}
                onPick={pick}
              />
            ))}
          </View>
        </GlassSurface>
      </Animated.View>
    </>
  );
}

/* ------------------------------------------------------------ the chip ---- */

/**
 * The small "+" chip next to the heart: the always-reachable way into the
 * picker (long-press on the heart is a shortcut, not the only door). Shows your
 * reaction in orange once you've picked one.
 */
export function ReactionChip({ post, onPress }: { post: ApiPost; onPress: () => void }) {
  const reduced = useReducedMotion();
  const mine = post.viewer?.reaction ?? null;
  const scale = useSharedValue(1);
  const previous = useRef(mine);

  useEffect(() => {
    if (mine && mine !== previous.current && !reduced) {
      scale.set(
        withSequence(
          withTiming(0.75, { duration: 90 }),
          withSpring(1, { damping: 26, stiffness: 320, mass: 0.6 }),
        ),
      );
    }
    previous.current = mine;
  }, [mine, reduced, scale]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        mine ? `Your reaction: ${REACTION_LABEL[mine]}. Change reaction` : "Add a reaction"
      }
      hitSlop={8}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={[styles.chip, mine && styles.chipActive]}
    >
      <Animated.View style={style}>
        <Icon
          icon={mine ? REACTION_ICON[mine] : PlusSignIcon}
          size={mine ? 18 : 16}
          color={mine ? ORANGE : pin.text}
          strokeWidth={2}
        />
      </Animated.View>
    </Pressable>
  );
}

/* ------------------------------------------------------------- summary ---- */

/** Icons for every reaction that has a count, then the total. Yours is orange. */
export function ReactionSummary({ post }: { post: ApiPost }) {
  const reduced = useReducedMotion();
  const total = reactionTotal(post);
  if (!total) return null;
  const mine = post.viewer?.reaction ?? null;
  const present = REACTION_TYPES.filter((t) => (post.reactions?.[t] ?? 0) > 0);
  const label = present
    .map((t) => `${REACTION_LABEL[t]} ${post.reactions?.[t] ?? 0}${t === mine ? ", yours" : ""}`)
    .join(", ");

  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(220)}
      accessible
      accessibilityLabel={`Reactions: ${label}`}
      style={styles.summary}
    >
      <View style={styles.summaryIcons}>
        {present.map((t, i) => (
          <View
            key={t}
            style={[
              styles.summaryIcon,
              i > 0 && { marginLeft: -6 },
              t === mine && { borderColor: ORANGE },
            ]}
          >
            <Icon
              icon={REACTION_ICON[t]}
              size={13}
              color={t === mine ? ORANGE : pin.text}
              strokeWidth={2}
            />
          </View>
        ))}
      </View>
      <Text style={styles.summaryText}>
        {mine ? <Text style={{ color: ORANGE }}>{REACTION_LABEL[mine]}</Text> : null}
        {mine ? " · " : ""}
        {formatCount(total)}
      </Text>
    </Animated.View>
  );
}

/* ----------------------------------------------------------- container ---- */

/**
 * Wraps the post page's action row. Renders the row, the reaction summary
 * under it, and — while `open` — the reaction picker springing up above the
 * row (in a transparent modal, so it's tappable wherever it lands).
 *
 * Put a {@link ReactionChip} in the row and/or long-press the heart to set
 * `open`.
 */
export function ReactionBar({
  post,
  open,
  onOpenChange,
  children,
}: {
  post: ApiPost;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The action row. */
  children: ReactNode;
}) {
  const row = useRef<View>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  useEffect(() => {
    if (!open) return;
    row.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }));
  }, [open]);

  const close = () => {
    onOpenChange(false);
    setAnchor(null);
  };

  return (
    <View>
      <View ref={row} collapsable={false}>
        {children}
      </View>
      <ReactionSummary post={post} />
      <Modal
        transparent
        visible={open && anchor !== null}
        statusBarTranslucent
        navigationBarTranslucent
        animationType="none"
        onRequestClose={close}
      >
        {anchor ? <Picker post={post} anchor={anchor} onClose={close} /> : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  pickerWrap: { position: "absolute" },
  picker: { borderRadius: 24, height: PICKER_HEIGHT },
  pickerRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    gap: 2,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 48,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderCurve: "continuous",
  },
  optionSelected: { backgroundColor: "rgba(236,88,0,0.16)" },
  optionIcon: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  optionLabel: { color: pin.text, fontSize: 13, fontWeight: "500" },
  particle: { position: "absolute" },
  chip: {
    height: 28,
    minWidth: 28,
    paddingHorizontal: 6,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  chipActive: { backgroundColor: "rgba(236,88,0,0.16)" },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    marginTop: -4,
    paddingBottom: 10,
  },
  summaryIcons: { flexDirection: "row" },
  summaryIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
    borderWidth: 1.5,
    borderColor: pin.bg,
  },
  summaryText: { color: pin.muted, fontSize: 13 },
});
