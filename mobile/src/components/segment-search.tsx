import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { pin } from "@/theme/pin";

const BOX = 44;

export type SegmentOption<T extends string> = { key: T; label: string };

/**
 * A two-or-more-way switch whose white pill slides to the chosen option, in
 * Titan One. `stretch` spreads the options across the full width.
 */
export function SlidingSegment<T extends string>({
  options,
  value,
  onChange,
  stretch = false,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  stretch?: boolean;
}) {
  const reduced = useReducedMotion();
  const [frames, setFrames] = useState<Partial<Record<T, { x: number; width: number }>>>({});
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    const f = frames[value];
    if (!f) return;
    if (!placed.current || reduced) {
      placed.current = true;
      x.set(f.x);
      width.set(f.width);
      return;
    }
    x.set(withSpring(f.x, { damping: 26, stiffness: 300, mass: 0.8 }));
    width.set(withSpring(f.width, { damping: 26, stiffness: 300, mass: 0.8 }));
  }, [value, frames, reduced, x, width]);
  const pill = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: x.get() }] }));

  return (
    <View style={[styles.segment, stretch && { flex: 1 }]} accessibilityRole="tablist">
      <Animated.View pointerEvents="none" style={[styles.pill, pill]} />
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) Haptics.selectionAsync().catch(() => undefined);
              onChange(o.key);
            }}
            onLayout={(e) => {
              const { x: left, width: w } = e.nativeEvent.layout;
              setFrames((cur) => (cur[o.key]?.x === left && cur[o.key]?.width === w ? cur : { ...cur, [o.key]: { x: left, width: w } }));
            }}
            style={[styles.item, stretch && { flex: 1, alignItems: "center" }]}
          >
            <Text style={[styles.itemText, on && { color: "#000000" }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The switch and a search button sharing a row: opening search stretches the
 * button into the field as the switch fades away; closing shrinks it back.
 */
export function SegmentSearch<T extends string>({
  options,
  value,
  onChange,
  searching,
  onSearching,
  query,
  onQuery,
  placeholder,
  stretch = false,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  searching: boolean;
  onSearching: (on: boolean) => void;
  query: string;
  onQuery: (q: string) => void;
  placeholder: string;
  stretch?: boolean;
}) {
  const reduced = useReducedMotion();
  const [row, setRow] = useState(0);
  const p = useSharedValue(searching ? 1 : 0);
  useEffect(() => {
    p.set(reduced ? (searching ? 1 : 0) : withTiming(searching ? 1 : 0, { duration: 300, easing: Easing.out(Easing.cubic) }));
  }, [searching, reduced, p]);
  const segment = useAnimatedStyle(() => ({ opacity: 1 - p.get(), transform: [{ scale: 0.96 + 0.04 * (1 - p.get()) }] }));
  const box = useAnimatedStyle(() => ({ width: BOX + Math.max(0, row - BOX) * p.get() }));

  return (
    <View style={styles.row} onLayout={(e) => setRow(e.nativeEvent.layout.width - 32)}>
      <Animated.View style={[segment, stretch && { flex: 1, marginRight: BOX + 10 }]} pointerEvents={searching ? "none" : "auto"}>
        <SlidingSegment options={options} value={value} onChange={onChange} stretch={stretch} />
      </Animated.View>
      <Animated.View style={[styles.morph, box]}>
        {searching ? (
          <TextInput
            value={query}
            onChangeText={onQuery}
            autoFocus
            placeholder={placeholder}
            placeholderTextColor={pin.muted}
            keyboardAppearance="dark"
            selectionColor="#EC5800"
            returnKeyType="search"
            style={styles.input}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={searching ? "Close search" : placeholder}
          hitSlop={6}
          onPress={() => {
            Haptics.selectionAsync().catch(() => undefined);
            if (searching) onQuery("");
            onSearching(!searching);
          }}
          style={styles.button}
        >
          <Icon icon={searching ? Cancel01Icon : Search01Icon} size={19} color={pin.text} strokeWidth={1.9} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 6, minHeight: BOX + 6 },
  segment: { flexDirection: "row", padding: 3, borderRadius: 22, backgroundColor: "#121212", borderWidth: 1, borderColor: "#1F1F1F" },
  item: { height: 36, paddingHorizontal: 22, borderRadius: 18, justifyContent: "center" },
  itemText: { color: pin.text, fontSize: 15, fontFamily: "TitanOne", lineHeight: 20 },
  pill: { position: "absolute", top: 3, left: 0, height: 36, borderRadius: 18, backgroundColor: "#FFFFFF" },
  morph: {
    position: "absolute",
    right: 16,
    top: 6,
    height: BOX,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    borderRadius: BOX / 2,
    backgroundColor: "#121212",
    borderWidth: 1,
    borderColor: "#262626",
    overflow: "hidden",
  },
  input: { flex: 1, paddingLeft: 16, padding: 0, color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex" },
  button: { width: BOX - 2, height: BOX - 2, alignItems: "center", justifyContent: "center" },
});
