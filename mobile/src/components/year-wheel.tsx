import { useRef, useState } from "react";
import { Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/* ------------------------------------------------------------ year wheel ---- */

const ROW = 56;
const VISIBLE = 5;
const THIS_YEAR = new Date().getFullYear();
/** Newest first. Nobody under 4 is signing up by themselves. */
const YEARS = Array.from({ length: 97 }, (_, i) => THIS_YEAR - 4 - i);
/**
 * Opens mid-list and nothing is selected until the person moves it: a neutral
 * age question, not one that nudges toward an "old enough" answer.
 */
const START = Math.floor(YEARS.length / 3);

export function YearWheel({ value, onChange }: { value: number | null; onChange: (year: number) => void }) {
  const ref = useRef<ScrollView>(null);
  const [centre, setCentre] = useState(START);
  const indexOf = (y: number) => Math.min(YEARS.length - 1, Math.max(0, Math.round(y / ROW)));

  function settle(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = indexOf(e.nativeEvent.contentOffset.y);
    setCentre(i);
    onChange(YEARS[i]);
  }

  function pick(i: number) {
    setCentre(i);
    onChange(YEARS[i]);
    ref.current?.scrollTo({ y: i * ROW, animated: true });
  }

  const shown = value ?? YEARS[centre];
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Birth year"
      accessibilityValue={{ text: value ? String(value) : "Not chosen yet" }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        const i = YEARS.indexOf(shown);
        // "Increment" means a later year, which sits higher in this list.
        pick(e.nativeEvent.actionName === "increment" ? Math.max(0, i - 1) : Math.min(YEARS.length - 1, i + 1));
      }}
      style={{ height: ROW * VISIBLE, borderRadius: 24, borderCurve: "continuous", backgroundColor: pin.card, overflow: "hidden" }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 12,
          right: 12,
          top: ROW * 2,
          height: ROW,
          borderRadius: 16,
          borderCurve: "continuous",
          backgroundColor: value ? "rgba(236,88,0,0.2)" : pin.fill,
          borderWidth: 1.5,
          borderColor: value ? ORANGE : "transparent",
        }}
      />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: START * ROW }}
        contentContainerStyle={{ paddingVertical: ROW * 2 }}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const i = indexOf(e.nativeEvent.contentOffset.y);
          if (i !== centre) setCentre(i);
        }}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={settle}
      >
        {YEARS.map((year, i) => {
          const d = Math.abs(i - centre);
          return (
            <Pressable key={year} onPress={() => pick(i)} style={{ height: ROW, alignItems: "center", justifyContent: "center" }}>
              <Text
                style={{
                  color: d === 0 ? pin.text : pin.muted,
                  fontSize: d === 0 ? 28 : 22,
                  fontWeight: d === 0 ? "700" : "500",
                  opacity: d === 0 ? 1 : d === 1 ? 0.7 : 0.35,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {year}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
