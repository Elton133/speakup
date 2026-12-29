import { ArrowLeft01Icon, ArrowRight01Icon, CheckmarkCircle02Icon, GlobeIcon, LockIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { useCreateCircle } from "@/api/social";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

type Visibility = "private" | "public";
const TYPES: { key: Visibility; title: string; detail: string; icon: typeof GlobeIcon }[] = [
  { key: "public", title: "public circle", detail: "anyone can find it and join", icon: GlobeIcon },
  { key: "private", title: "private circle", detail: "invite or link only", icon: LockIcon },
];

/**
 * Start a circle: pick public or private, give it a name, go. You land in
 * the new circle, ready to invite people.
 */
export function StartCircleSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const reduced = useReducedMotion();
  const create = useCreateCircle();
  const [step, setStep] = useState<"main" | "type">("main");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [name, setName] = useState("");
  const type = TYPES.find((t) => t.key === visibility)!;
  const ready = name.trim().length > 0 && !create.isPending;

  function close() {
    onClose();
    setStep("main");
  }

  function start() {
    if (!ready) return;
    create.mutate(
      { name: name.trim(), visibility },
      {
        onSuccess: ({ circle }) => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          close();
          setName("");
          router.push({ pathname: "/circles/[id]", params: { id: circle.id, name: circle.name } } as unknown as Href);
        },
        onError: (e) => toast({ title: "Couldn't start the circle", detail: errorText(e), tone: "error" }),
      },
    );
  }

  const fade = reduced ? undefined : FadeIn.duration(180);
  const out = reduced ? undefined : FadeOut.duration(120);

  return (
    <PinSheet visible={visible} onClose={close} grabber>
      {step === "main" ? (
        <Animated.View key="main" entering={fade} exiting={out} style={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>
            start a circle
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${type.title}, ${type.detail}. Change`}
            onPress={() => setStep("type")}
            style={({ pressed }) => [styles.typeRow, pressed && { opacity: 0.8 }]}
          >
            <Icon icon={type.icon} size={22} color={pin.text} strokeWidth={1.8} />
            <View style={{ flex: 1 }}>
              <Text style={styles.typeTitle}>{type.title}</Text>
              <Text style={styles.typeDetail}>{type.detail}</Text>
            </View>
            <Icon icon={ArrowRight01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
          </Pressable>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="give it a name"
            placeholderTextColor={pin.muted}
            maxLength={40}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            returnKeyType="go"
            onSubmitEditing={start}
            accessibilityLabel="Circle name"
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready, busy: create.isPending }}
            disabled={!ready}
            onPress={start}
            style={({ pressed }) => [styles.go, { backgroundColor: ready ? ORANGE : "#2A2A28" }, pressed && { opacity: 0.85 }]}
          >
            {create.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={[styles.goText, !ready && { color: pin.muted }]}>start a circle</Text>
            )}
          </Pressable>
        </Animated.View>
      ) : (
        <Animated.View key="type" entering={fade} exiting={out} style={styles.body}>
          <View style={styles.typeHead}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => setStep("main")} style={styles.back}>
              <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={1.8} />
            </Pressable>
            <Text accessibilityRole="header" style={styles.title}>
              select circle type
            </Text>
            <View style={{ width: 40 }} />
          </View>
          {TYPES.map((t) => {
            const on = t.key === visibility;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  setVisibility(t.key);
                  setStep("main");
                }}
                style={({ pressed }) => [styles.typeRow, on && styles.typeOn, pressed && { opacity: 0.8 }]}
              >
                <Icon icon={t.icon} size={22} color={pin.text} strokeWidth={1.8} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.typeTitle}>{t.title}</Text>
                  <Text style={styles.typeDetail}>{t.detail}</Text>
                </View>
                {on ? <Icon icon={CheckmarkCircle02Icon} size={22} color={ORANGE} strokeWidth={1.8} /> : null}
              </Pressable>
            );
          })}
        </Animated.View>
      )}
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 14 },
  title: { color: pin.text, fontSize: 18, fontWeight: "800", textAlign: "center" },
  typeHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#2A2A28" },
  typeRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18, backgroundColor: "#262624", borderWidth: 1, borderColor: "#34342F" },
  typeOn: { borderColor: ORANGE },
  typeTitle: { color: pin.text, fontSize: 16, fontWeight: "700" },
  typeDetail: { color: pin.muted, fontSize: 13, marginTop: 2 },
  input: { height: 56, paddingHorizontal: 18, borderRadius: 18, backgroundColor: "#262624", color: pin.text, fontSize: 17, fontFamily: "GoogleSansFlex" },
  go: { height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center", marginTop: 4 },
  goText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800", lineHeight: 21 },
});
