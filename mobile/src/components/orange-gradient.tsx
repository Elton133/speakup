import { useId } from "react";
import { StyleSheet } from "react-native";
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";

/**
 * The Forooms orange as a gradient: warm light orange at the top left into
 * the brand orange into a deep burnt orange, with a soft glow. Lay it behind
 * a view's content (it fills its parent).
 */
export function OrangeGradient() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={`o${id}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FF9A4D" />
          <Stop offset="0.5" stopColor="#EC5800" />
          <Stop offset="1" stopColor="#A8340A" />
        </LinearGradient>
        <RadialGradient id={`g${id}`} cx="0.85" cy="0.1" r="0.6">
          <Stop offset="0" stopColor="#FFD9A8" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#FFD9A8" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#o${id})`} />
      <Circle cx="85%" cy="10%" r="60%" fill={`url(#g${id})`} />
    </Svg>
  );
}
