import { Tick02Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, type ComponentProps } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinSheet } from "@/components/pin-sheet";
import { pin } from "@/theme/pin";

export const ACCENT = "#EC5800";

type IconType = ComponentProps<typeof Icon>["icon"];

export type SheetOption<K extends string = string> = {
  key: K;
  label: string;
  icon?: IconType;
  /** One plain line. Tiles show the selected option's line under the row. */
  description?: string;
};

/** How long the chosen tile gets to bounce before the sheet slides away. */
const CLOSE_AFTER_MS = 240;

/* ------------------------------------------------------------- tiles ---- */

/**
 * The "Start creating now" sheet, made reusable: an X, a centred title, and a
 * row of big rounded-square tiles with a label underneath. More than four
 * options wrap onto further rows.
 *
 * Choosing calls `onSelect`, lets the tile bounce, then closes. Pass
 * `closeOnSelect={false}` to keep it open.
 */
export function OptionSheet<K extends string>({
  visible,
  onClose,
  title,
  options,
  selected,
  onSelect,
  closeOnSelect = true,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  options: readonly SheetOption<K>[];
  selected?: K;
  onSelect: (key: K) => void;
  closeOnSelect?: boolean;
}) {
  const current = options.find((option) => option.key === selected);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function choose(key: K) {
    Haptics.selectionAsync().catch(() => undefined);
    onSelect(key);
    if (!closeOnSelect) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(onClose, CLOSE_AFTER_MS);
  }

  return (
    <PinSheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.tiles} accessibilityRole="radiogroup">
        {options.map((option, index) => (
          <OptionTile
            key={option.key}
            option={option}
            index={index}
            selected={option.key === selected}
            onPress={() => choose(option.key)}
          />
        ))}
      </View>
      {current?.description ? (
        <Animated.View key={current.key} entering={FadeIn.duration(220)}>
          <Text accessibilityLiveRegion="polite" style={styles.description}>
            {current.description}
          </Text>
        </Animated.View>
      ) : null}
    </PinSheet>
  );
}

function OptionTile<K extends string>({
  option,
  index,
  selected,
  onPress,
}: {
  option: SheetOption<K>;
  index: number;
  selected: boolean;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const previous = useRef(selected);

  useEffect(() => {
    if (selected && !previous.current && !reduced) {
      scale.set(
        withSequence(
          withTiming(0.95, { duration: 90 }),
          withSpring(1, { damping: 26, stiffness: 320, mass: 0.6 }),
        ),
      );
    }
    previous.current = selected;
  }, [selected, reduced, scale]);

  const tileStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Animated.View
      entering={
        reduced
          ? undefined
          : FadeInDown.delay(60 + index * 45)
              .springify().damping(26)
              .damping(16)
              .stiffness(220)
      }
      style={styles.item}
    >
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={option.label}
        accessibilityHint={option.description}
        accessibilityState={{ selected, checked: selected }}
        onPress={onPress}
        style={({ pressed }) => [styles.itemInner, pressed && { opacity: 0.75 }]}
      >
        <Animated.View style={[styles.tile, selected && styles.tileSelected, tileStyle]}>
          {option.icon ? (
            <Icon
              icon={option.icon}
              size={26}
              color={selected ? ACCENT : pin.text}
              strokeWidth={1.6}
            />
          ) : null}
          {selected ? (
            <Animated.View
              entering={reduced ? undefined : ZoomIn.springify().damping(26)}
              style={styles.badge}
            >
              <Icon icon={Tick02Icon} size={13} color="#FFFFFF" strokeWidth={2.6} />
            </Animated.View>
          ) : null}
        </Animated.View>
        <Text numberOfLines={2} style={[styles.label, selected && { color: pin.text }]}>
          {option.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/* -------------------------------------------------------------- list ---- */

/**
 * The rows on their own, for sheets that need a list plus something else
 * (Report: the reasons, then a thank-you).
 */
export function OptionList<K extends string>({
  options,
  selected,
  onSelect,
  trailing = "check",
}: {
  options: readonly SheetOption<K>[];
  selected?: K;
  onSelect: (key: K) => void;
  /** "chevron" for rows that lead on rather than pick a value. */
  trailing?: "check" | "chevron" | "none";
}) {
  const reduced = useReducedMotion();
  return (
    <View accessibilityRole={trailing === "check" ? "radiogroup" : undefined}>
      {options.map((option, index) => {
        const on = option.key === selected;
        return (
          <Animated.View
            key={option.key}
            entering={
              reduced ? undefined : FadeInDown.delay(40 + Math.min(index, 10) * 30).duration(320)
            }
          >
            <Pressable
              accessibilityRole={trailing === "check" ? "radio" : "button"}
              accessibilityLabel={option.label}
              accessibilityHint={option.description}
              accessibilityState={trailing === "check" ? { selected: on, checked: on } : undefined}
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                onSelect(option.key);
              }}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: pin.fill }]}
            >
              {option.icon ? (
                <View style={[styles.rowIcon, on && styles.rowIconOn]}>
                  <Icon
                    icon={option.icon}
                    size={22}
                    color={on ? ACCENT : pin.text}
                    strokeWidth={1.6}
                  />
                </View>
              ) : null}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.rowLabel}>{option.label}</Text>
                {option.description ? (
                  <Text numberOfLines={2} style={styles.rowDetail}>
                    {option.description}
                  </Text>
                ) : null}
              </View>
              {trailing === "check" && on ? (
                <Animated.View
                  entering={reduced ? undefined : ZoomIn.springify().damping(26)}
                  style={styles.rowCheck}
                >
                  <Icon icon={Tick02Icon} size={14} color="#FFFFFF" strokeWidth={2.6} />
                </Animated.View>
              ) : null}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

/**
 * The same sheet as `OptionSheet`, as rows (icon, label, description, check)
 * for lists too long for tiles. Scrolls when it outgrows ~60% of the screen.
 */
export function ListSheet<K extends string>({
  visible,
  onClose,
  title,
  options,
  selected,
  onSelect,
  closeOnSelect = true,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  options: readonly SheetOption<K>[];
  selected?: K;
  onSelect: (key: K) => void;
  closeOnSelect?: boolean;
}) {
  const { height } = useWindowDimensions();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <PinSheet visible={visible} onClose={onClose} title={title}>
      <ScrollView
        style={{ maxHeight: height * 0.6 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.list}
      >
        <OptionList
          options={options}
          selected={selected}
          onSelect={(key) => {
            onSelect(key);
            if (!closeOnSelect) return;
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(onClose, CLOSE_AFTER_MS);
          }}
        />
      </ScrollView>
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  tiles: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: 14,
    rowGap: 18,
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 20,
  },
  item: { width: 80 },
  itemInner: { alignItems: "center", gap: 10 },
  tile: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    borderCurve: "continuous",
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: pin.fill,
  },
  tileSelected: { borderColor: ACCENT, backgroundColor: "rgba(236,88,0,0.14)" },
  badge: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ACCENT,
    borderWidth: 2,
    borderColor: pin.sheet,
  },
  label: { color: pin.text, fontSize: 14, fontWeight: "500", textAlign: "center" },
  description: {
    color: pin.muted,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    paddingHorizontal: 32,
    paddingBottom: 12,
  },
  list: { paddingHorizontal: 12, paddingBottom: 8 },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 18,
    borderCurve: "continuous",
  },
  rowIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  rowIconOn: { backgroundColor: "rgba(236,88,0,0.16)" },
  rowLabel: { color: pin.text, fontSize: 16, fontWeight: "500" },
  rowDetail: { color: pin.muted, fontSize: 13, lineHeight: 18 },
  rowCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ACCENT,
  },
});
