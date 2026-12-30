import { useState, type ReactNode } from "react";
import { Keyboard, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeInLeft, FadeInRight, FadeOutLeft, FadeOutRight, useReducedMotion } from "react-native-reanimated";

/**
 * Steps inside one bottom sheet (start a circle → select circle type, host a
 * room → who's it for / pinned item). The sheet keeps one height, and the
 * steps slide sideways over each other: forward comes in from the right,
 * back from the left. Nothing jumps, because both steps share the same spot.
 */
export function useSheetSteps<T extends string>(first: T) {
  const [step, setStep] = useState<T>(first);
  const [dir, setDir] = useState<1 | -1>(1);
  return {
    step,
    dir,
    forward: (next: T) => {
      Keyboard.dismiss();
      setDir(1);
      setStep(next);
    },
    back: (to: T = first) => {
      Keyboard.dismiss();
      setDir(-1);
      setStep(to);
    },
    reset: () => {
      setDir(1);
      setStep(first);
    },
  };
}

/** The sheet height for stepped sheets: half the screen (as in the reference), more on small phones. */
export function useStepSheetRatio(minHeight = 430) {
  const { height } = useWindowDimensions();
  return Math.min(0.9, Math.max(0.5, minHeight / height));
}

const EASE = Easing.out(Easing.cubic);

/** One step. Render the current one, keyed by its name, inside <SheetStack>. */
export function SheetStep({ id, dir, children }: { id: string; dir: 1 | -1; children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      key={id}
      entering={reduced ? undefined : (dir > 0 ? FadeInRight : FadeInLeft).duration(260).easing(EASE)}
      exiting={reduced ? undefined : (dir > 0 ? FadeOutLeft : FadeOutRight).duration(200).easing(EASE)}
      style={StyleSheet.absoluteFill}
    >
      {children}
    </Animated.View>
  );
}

/** Holds the steps in one place so they can overlap while sliding. */
export function SheetStack({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, overflow: "hidden" }}>{children}</View>;
}
