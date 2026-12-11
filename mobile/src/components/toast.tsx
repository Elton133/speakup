import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { TOAST_MS } from "@/theme/motion";

/**
 * Transient feedback that does not interrupt.
 *
 * This exists because the app used `Alert.alert` for everything — success
 * confirmations, action menus and validation alike. A system alert seizes the
 * screen and demands a tap to dismiss, which is right for "delete this
 * account?" and wrong for "draft saved". Alerts are now reserved for decisions
 * the user must actually make; everything reporting an outcome comes here.
 *
 * Looks like the "See more like this" toast: a light pill floating near the
 * bottom, dark text, and an optional dark action button (e.g. Undo).
 */

export type ToastTone = "neutral" | "success" | "error";

type ToastAction = { label: string; onPress: () => void };
type Toast = { id: number; title: string; detail?: string; tone: ToastTone; action?: ToastAction };

type ShowToast = (input: {
  title: string;
  detail?: string;
  tone?: ToastTone;
  action?: ToastAction;
}) => void;

const ToastContext = createContext<ShowToast | null>(null);

/** Clears the floating tab bar on tab screens; harmless elsewhere. */
const BOTTOM_OFFSET = 76;

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>");
  return show;
}

export function ToastProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(0);

  const show = useCallback<ShowToast>(({ title, detail, tone = "neutral", action }) => {
    if (timer.current) clearTimeout(timer.current);
    nextId.current += 1;
    setToast({ id: nextId.current, title, detail, tone, action });
    // VoiceOver does not read a view that simply appears; announce it.
    AccessibilityInfo.announceForAccessibility(detail ? `${title}. ${detail}` : title);
    // A toast with an action stays a little longer so it can be reached.
    timer.current = setTimeout(() => setToast(null), action ? TOAST_MS + 1700 : TOAST_MS);
  }, []);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? <ToastView key={toast.id} toast={toast} onDismiss={dismiss} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();

  return (
    <Animated.View
      pointerEvents="box-none"
      entering={reduced ? undefined : FadeInDown.duration(240)}
      exiting={reduced ? undefined : FadeOutDown.duration(180)}
      style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + BOTTOM_OFFSET }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${toast.title}. Dismiss`}
        onPress={onDismiss}
        style={styles.toast}
      >
        {toast.tone === "error" ? <View style={styles.errorDot} /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>{toast.title}</Text>
          {toast.detail ? <Text style={styles.detail}>{toast.detail}</Text> : null}
        </View>
        {toast.action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toast.action.label}
            onPress={() => {
              toast.action?.onPress();
              onDismiss();
            }}
            style={({ pressed }) => [styles.action, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.actionLabel}>{toast.action.label}</Text>
          </Pressable>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16 },
  toast: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 18,
    paddingRight: 10,
    paddingVertical: 10,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: "#E7E6E1",
    boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
  },
  errorDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF3040" },
  title: { color: "#111111", fontSize: 15, fontWeight: "500" },
  detail: { color: "#55554F", fontSize: 13, lineHeight: 18 },
  action: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderCurve: "continuous",
    justifyContent: "center",
    backgroundColor: "#111111",
  },
  actionLabel: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
});

/** Pulls a readable sentence out of whatever a mutation rejected with. */
export function errorText(error: unknown, fallback = "Please try again.") {
  return error instanceof Error && error.message ? error.message : fallback;
}
