import { css, cubicBezier, Easing } from "react-native-reanimated";

/**
 * Motion tokens.
 *
 * Every curve and duration comes from here so nothing is approximated per call
 * site. These are the strong curves — Reanimated's built-in `Easing.out(...)`
 * is as weak as CSS's default and reads as mushy at these durations.
 */

/** Entering, exiting, press feedback. Movement is visible immediately. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** Something already on screen moving or morphing to a new position. */
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

/**
 * The same curves for Reanimated CSS transitions (`transitionTimingFunction`
 * on an Animated component).
 *
 * These must be the objects `cubicBezier()` returns, not strings. Reanimated's
 * CSS engine only recognises the predefined keywords in string form — `linear`,
 * `ease`, `ease-in`, `ease-out`, `ease-in-out`, `step-start`, `step-end` — and
 * throws on a `"cubic-bezier(...)"` string at mount.
 */
export const CSS_EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
export const CSS_EASE_IN_OUT = cubicBezier(0.77, 0, 0.175, 1);

export const motionDuration = {
  /** Touched dozens of times a day, so it stays near-imperceptible. */
  press: 120,
  /**
   * The navigation bar. Tab switches happen 100+ times a day, so this exists
   * only to stop a 48→92px jump reading as a glitch — not to decorate it.
   */
  tab: 180,
  /** An indicator travelling across a segmented control. */
  travel: 240,
  /** The like/save toggle pop. Long enough to read as a reaction, not a bounce. */
  pop: 420,
} as const;

/**
 * The toggle pop: overshoot, settle back under, rest.
 *
 * Declared once here rather than per call site. `css.keyframes()` at module
 * scope is processed a single time and shared by every component that uses it;
 * calling it inside a component builds a new rule each render and restarts the
 * animation.
 *
 * CSS animations ignore the OS Reduce Motion setting — unlike `withTiming` and
 * friends — so every caller must shorten `animationDuration` itself when
 * `useReducedMotion()` is true. Shorten to 1ms, never 0: a zero-length
 * animation is dropped entirely rather than snapping to its end state.
 */
/** A toast dropping in from above the safe area. */
export const TOAST_IN = css.keyframes({
  from: { opacity: 0, transform: [{ translateY: -14 }] },
  to: { opacity: 1, transform: [{ translateY: 0 }] },
});

/** How long a toast stays before it dismisses itself. */
export const TOAST_MS = 2800;

export const SKELETON_PULSE = css.keyframes({
  "50%": { opacity: 0.45 },
});

/** How long one skeleton pulse takes. Slow enough to read as "waiting". */
export const SKELETON_PULSE_MS = 1100;

export const TOGGLE_POP = css.keyframes({
  "0%": { transform: [{ scale: 1 }] },
  "35%": { transform: [{ scale: 1.32 }] },
  "65%": { transform: [{ scale: 0.92 }] },
  "100%": { transform: [{ scale: 1 }] },
});

/** The press-feedback scale. 3% is the ceiling for something touched this often. */
export const PRESS_SCALE = 0.97;
