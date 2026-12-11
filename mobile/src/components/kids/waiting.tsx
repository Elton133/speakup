import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sendParentConsent } from "@/api/ages";
import { useAuth } from "@/auth/auth-context";
import { AppText as Text } from "@/components/app-text";
import { AuthField } from "@/components/auth-field";
import { Glim } from "./glim";
import { GrownUpsPanel } from "./grown-ups-panel";
import { HoldToConfirm, KidButton, KidsBackground, kidsText } from "./kids-ui";
import { kids } from "./kids-theme";

const POLL_MS = 3000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * "Waiting for your grown-up to approve." Honest about what is happening:
 * nothing in the kids world opens until a parent says yes. It checks back on
 * its own every few seconds, so approval lands without a tap.
 */
export function KidsWaiting() {
  const insets = useSafeAreaInsets();
  const { refreshUser } = useAuth();
  const [resend, setResend] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [grownUps, setGrownUps] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      refreshUser().catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [refreshUser]);

  async function send() {
    if (!EMAIL.test(email.trim())) {
      setStatus("error");
      return;
    }
    setStatus("sending");
    try {
      await sendParentConsent(email.trim());
      setStatus("sent");
      setResend(false);
    } catch {
      setStatus("error");
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: kids.bg }}>
      <KidsBackground />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingTop: insets.top + 32,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: 24,
          gap: 22,
          alignItems: "center",
        }}
      >
        <Glim size={170} mood="sleepy" />
        <Animated.View entering={FadeInDown.delay(150)} style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={[kidsText.h1, { textAlign: "center" }]}>
            Waiting for your grown-up to approve
          </Text>
          <Text accessibilityLiveRegion="polite" style={[kidsText.body, { textAlign: "center" }]}>
            {status === "sent"
              ? "We sent it again! Ask your grown-up to check their email."
              : "We sent your grown-up an email. When they say yes, your adventure starts right here."}
          </Text>
        </Animated.View>
        <WaitingDots />

        {resend ? (
          <Animated.View entering={FadeIn} style={{ alignSelf: "stretch", gap: 12 }}>
            <AuthField
              label="Your grown-up's email"
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                if (status === "error") setStatus("idle");
              }}
              placeholder="grown-up@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={status === "error" ? "Check the email and try again." : undefined}
            />
            <KidButton
              label={status === "sending" ? "Sending…" : "Send it"}
              color="sky"
              disabled={status === "sending"}
              onPress={send}
            />
          </Animated.View>
        ) : (
          <KidButton label="Send it again" color="sky" onPress={() => setResend(true)} style={{ alignSelf: "stretch" }} />
        )}

        <View style={{ alignSelf: "stretch", gap: 16, paddingTop: 12 }}>
          {grownUps ? (
            <Animated.View entering={FadeInDown}>
              <GrownUpsPanel />
            </Animated.View>
          ) : (
            <View style={{ alignItems: "center" }}>
              <HoldToConfirm label="Grown-ups" onConfirm={() => setGrownUps(true)} />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** Three dots that take turns hopping: "still waiting", without words. */
function WaitingDots() {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", gap: 12, paddingVertical: 8 }}
    >
      {["#FFC93C", "#F15BB5", "#4CC9F0"].map((c, i) => (
        <HopDot key={c} color={c} index={i} />
      ))}
    </View>
  );
}

function HopDot({ color, index }: { color: string; index: number }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.set(
      withDelay(
        index * 180,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 300, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) }),
            withTiming(0, { duration: 400 }),
          ),
          -1,
        ),
      ),
    );
    return () => cancelAnimation(t);
  }, [reduced, index, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -t.get() * 14 }] }));
  return <Animated.View style={[{ width: 18, height: 18, borderRadius: 9, backgroundColor: color }, style]} />;
}
