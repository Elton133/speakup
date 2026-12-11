import type { ComponentProps, ReactNode } from "react";
import { forwardRef, useState } from "react";
import type { PressableProps, StyleProp, ViewStyle } from "react-native";
import { Pressable, type View } from "react-native";
import Animated, { useReducedMotion, type CSSStyle } from "react-native-reanimated";
import { CSS_EASE_OUT, motionDuration, PRESS_SCALE } from "@/theme/motion";

/**
 * The pressable itself is the animated node, not a view inside it.
 *
 * With an inner wrapper, a `layout` animation would move the wrapper while the
 * plain Pressable around it resized instantly — so the element would morph
 * smoothly while everything beside it snapped to the new arrangement. One node
 * carries the style, the press transform and the layout animation together.
 */
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type AnimatedViewProps = ComponentProps<typeof Animated.View>;

export const PressableScale = forwardRef<
  View,
  Omit<PressableProps, "children" | "style"> & {
    children: ReactNode;
    /**
     * Reanimated's CSS style type, not React Native's: the style lands on an
     * animated component, so it may carry CSS transition props whose easing is
     * a `cubicBezier()` object rather than a string.
     */
    style?: StyleProp<CSSStyle<ViewStyle>>;
    /** Forwarded so callers can animate this element's reflow. */
    layout?: AnimatedViewProps["layout"];
  }
>(function PressableScale({ children, style, layout, ...props }, ref) {
  const [pressed, setPressed] = useState(false);
  // Reduce Motion turns off the scale, not the feedback: a press still has to
  // acknowledge itself, and a fade is not motion. Same for the layout
  // animation, which is a reflow the user asked not to see move.
  const reduced = useReducedMotion();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      ref={ref}
      layout={reduced ? undefined : layout}
      onPressIn={(event) => {
        setPressed(true);
        props.onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        props.onPressOut?.(event);
      }}
      pressRetentionOffset={16}
      style={[
        style,
        {
          transform: [{ scale: pressed && !reduced ? PRESS_SCALE : 1 }],
          opacity: pressed ? 0.82 : 1,
          // Reanimated CSS transitions take camelCased style keys, as a list —
          // not a CSS shorthand string like "transform, opacity", which matches
          // no property and silently animates nothing.
          transitionProperty: ["transform", "opacity"],
          transitionDuration: `${motionDuration.press}ms`,
          // The real ease-out curve; the CSS keyword is noticeably weaker.
          transitionTimingFunction: CSS_EASE_OUT,
        },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
});
