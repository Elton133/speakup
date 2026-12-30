import { ArrowLeft01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useState, type ReactNode } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { EASE_OUT } from "@/theme/motion";
import { pin, pinRadius } from "@/theme/pin";

/**
 * The dark bottom sheet from the designs.
 *
 * Custom rather than `@expo/ui`'s native BottomSheet because the pin-actions
 * design floats a preview across the sheet's top edge, half outside it. A
 * native sheet clips its content to its own bounds, so that layout cannot be
 * built inside one.
 */
export function PinSheet({
  visible,
  onClose,
  title,
  accessory,
  right,
  heightRatio,
  grabber = false,
  header = true,
  divider = false,
  onBack,
  round = false,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  /** Centred beside the close button, as in "Start creating now". */
  title?: string;
  /** Rendered centred, straddling the sheet's top edge. */
  accessory?: ReactNode;
  /** A trailing header action, e.g. share on the comments sheet. */
  right?: ReactNode;
  /**
   * A fixed height as a share of the screen, for sheets with scrolling
   * content. Dragging then works from the grabber and header only, so it
   * never fights the list inside.
   */
  heightRatio?: number;
  grabber?: boolean;
  /** False for a sheet with no close row at all (Share). */
  header?: boolean;
  divider?: boolean;
  /** A step inside the sheet: the X becomes a back arrow that calls this. */
  onBack?: () => void;
  /** The Clubhouse-style header: a round bordered close/back button and a bold title. */
  round?: boolean;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const offset = useSharedValue(height);
  /** 0 → 1 as the sheet settles: drives the small scale-up. */
  const settle = useSharedValue(0);
  /** The backdrop's own fade, so it never trails the sheet. */
  const fade = useSharedValue(0);
  const [mounted, setMounted] = useState(visible);
  // How tall the iOS keyboard is while it's up. A fixed-height sheet shrinks
  // by this much, so lifting it above the keyboard never pushes its top (and
  // the grabber you'd drag it down by) off the screen.
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const show = Keyboard.addListener("keyboardWillShow", (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardWillHide", () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Mount immediately on open; stay mounted through the closing slide.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (reduced) {
      settle.set(visible ? 1 : 0);
      fade.set(withTiming(visible ? 1 : 0, { duration: 160 }));
      offset.set(
        withTiming(visible ? 0 : height, { duration: 0 }, (finished) => {
          if (finished && !visible) scheduleOnRN(setMounted, false);
        }),
      );
      return;
    }
    if (visible) {
      fade.set(withTiming(1, { duration: 260, easing: EASE_OUT }));
      // Critically damped for the travel, so the sheet never lifts off the
      // bottom edge; the life comes from the scale, which may overshoot a hair.
      offset.set(withSpring(0, { damping: 26, stiffness: 240, mass: 0.9, overshootClamping: true }));
      settle.set(0);
      settle.set(withSpring(1, { damping: 26, stiffness: 190, mass: 0.8 }));
    } else {
      fade.set(withTiming(0, { duration: 220, easing: EASE_OUT }));
      settle.set(withTiming(0, { duration: 220, easing: EASE_OUT }));
      offset.set(
        withTiming(height, { duration: 240, easing: EASE_OUT }, (finished) => {
          if (finished) scheduleOnRN(setMounted, false);
        }),
      );
    }
  }, [visible, height, reduced, offset, settle, fade]);

  const drag = Gesture.Pan()
    .activeOffsetY(8)
    // Pulling the sheet down while typing first puts the keyboard away.
    .onStart(() => {
      scheduleOnRN(dismissKeyboard);
    })
    .onUpdate((event) => {
      offset.set(Math.max(0, event.translationY));
    })
    .onEnd((event) => {
      if (event.translationY > 120 || event.velocityY > 900) {
        scheduleOnRN(onClose);
      } else {
        offset.set(withTiming(0, { duration: 200, easing: EASE_OUT }));
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transformOrigin: "bottom",
    transform: [{ translateY: offset.get() }, { scale: 0.94 + settle.get() * 0.06 }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: fade.get() * Math.max(0, 1 - offset.get() / height),
  }));

  if (!mounted) return null;

  const top = (
    <View>
      {grabber ? <View style={[styles.grabber, round && { marginTop: 5 }]} /> : null}
      {header ? (
        <View style={[styles.header, round && styles.headerRound, divider && styles.divider]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={onBack ? "Back" : "Close"}
            hitSlop={14}
            onPress={onBack ?? onClose}
            style={round ? styles.closeRound : styles.close}
          >
            <Icon icon={onBack ? ArrowLeft01Icon : Cancel01Icon} size={round ? 22 : 26} color={pin.text} strokeWidth={round ? 2 : 1.6} />
          </Pressable>
          {title ? (
            // The centred title spans the row; it must never take the X's taps.
            <View pointerEvents="none">
              <Text style={[styles.title, round && styles.titleBold]} accessibilityRole="header">
                {title}
              </Text>
            </View>
          ) : null}
          {right ? <View style={styles.right}>{right}</View> : null}
        </View>
      ) : null}
    </View>
  );
  const fixed = heightRatio !== undefined;
  const body = (
    <Animated.View
      style={[
        styles.sheet,
        { paddingBottom: fixed ? 0 : Math.max(insets.bottom, 16) + 12 },
        // Sized to its content, but never taller than the screen above the
        // keyboard: past that, the content scrolls inside the sheet.
        !fixed && { maxHeight: height - keyboard - insets.top - 12 },
        fixed && {
          height: keyboard
            ? Math.min(height * heightRatio, height - keyboard - insets.top - 12)
            : height * heightRatio,
        },
        sheetStyle,
      ]}
    >
      {/* box-none: this layer spans the full width, and without it the
          invisible part sat over the header and swallowed taps on the X. */}
      {accessory ? (
        <View style={styles.accessory} pointerEvents="box-none">
          {accessory}
        </View>
      ) : null}
      {fixed ? (
        <>
          <GestureDetector gesture={drag}>{top}</GestureDetector>
          <View style={{ flex: 1, paddingBottom: keyboard ? 8 : Math.max(insets.bottom, 12) }}>
            {children}
          </View>
        </>
      ) : (
        <>
          {top}
          <View style={{ flexShrink: 1 }}>{children}</View>
        </>
      )}
    </Animated.View>
  );

  return (
    <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={onClose}>
      {/* A Modal is its own native root, so gestures need their own handler root. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: pin.backdrop }, backdropStyle]}
        >
          <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.keyboard}
          pointerEvents="box-none"
        >
          {fixed ? body : <GestureDetector gesture={drag}>{body}</GestureDetector>}
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * A plain function for the drag gesture to call back to. The gesture runs on
 * the UI thread, which can't be handed the `Keyboard` module object itself.
 */
function dismissKeyboard() {
  Keyboard.dismiss();
}

const styles = StyleSheet.create({
  keyboard: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    justifyContent: "flex-end",
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    marginTop: 8,
    backgroundColor: "#3A3A3A",
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#262626" },
  right: { position: "absolute", right: 22 },
  sheet: {
    backgroundColor: pin.sheet,
    borderTopLeftRadius: pinRadius.sheet,
    borderTopRightRadius: pinRadius.sheet,
    borderCurve: "continuous",
    // Black like the page; a thin edge sets the sheet apart from it.
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: pin.edge,
  },
  accessory: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    transform: [{ translateY: "-50%" }],
    zIndex: 2,
  },
  header: {
    minHeight: 76,
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  // IMG_9295: the round button's centre sits 36pt below the sheet's top edge.
  headerRound: { minHeight: 52 },
  close: {
    // Above the title and the accessory layer.
    position: "absolute",
    left: 22,
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 3,
  },
  closeRound: {
    position: "absolute",
    left: 23,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#262626",
    zIndex: 3,
  },
  titleBold: { fontSize: 21, lineHeight: 27 },
  title: {
    color: pin.text,
    fontSize: 19,
    lineHeight: 25,
    fontFamily: "TitanOne",
    textAlign: "center",
  },
});
