import { GlobeIcon, LockIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { ChoiceRow } from "@/components/choice-row";
import { PinSheet } from "@/components/pin-sheet";
import { SheetStack, SheetStep, useSheetSteps, useStepSheetRatio } from "@/components/sheet-steps";
import { errorText, useToast } from "@/components/toast";
import { useCreateCircle } from "@/api/social";
import { pin } from "@/theme/pin";
import { BUTTON_HEIGHT, buttonLabel } from "@/theme/type";
import { field } from "@/theme/field";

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
  const create = useCreateCircle();
  const steps = useSheetSteps<"main" | "type">("main");
  const ratio = useStepSheetRatio();
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [name, setName] = useState("");
  const type = TYPES.find((t) => t.key === visibility)!;
  const ready = name.trim().length > 0 && !create.isPending;

  function close() {
    onClose();
    steps.reset();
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

  return (
    <PinSheet
      visible={visible}
      onClose={close}
      grabber
      round
      heightRatio={ratio}
      title={steps.step === "main" ? "start a circle" : "select circle type"}
      onBack={steps.step === "main" ? undefined : () => steps.back()}
    >
      <SheetStack>
        {steps.step === "main" ? (
          <SheetStep id="main" dir={steps.dir}>
            <View style={styles.body}>
              <ChoiceRow
                icon={type.icon}
                title={type.title}
                detail={type.detail}
                selected
                chevron
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  steps.forward("type");
                }}
              />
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
                style={({ pressed }) => [styles.go, { backgroundColor: ready ? ORANGE : "#1A1A1A" }, pressed && { opacity: 0.85 }]}
              >
                {create.isPending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={[styles.goText, !ready && { color: pin.muted }]}>start a circle</Text>
                )}
              </Pressable>
            </View>
          </SheetStep>
        ) : (
          <SheetStep id="type" dir={steps.dir}>
            <View style={styles.choices}>
              {TYPES.map((t) => (
                <ChoiceRow
                  key={t.key}
                  icon={t.icon}
                  title={t.title}
                  detail={t.detail}
                  selected={t.key === visibility}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => undefined);
                    setVisibility(t.key);
                    steps.back();
                  }}
                />
              ))}
            </View>
          </SheetStep>
        )}
      </SheetStack>
    </PinSheet>
  );
}

// Measured off IMG_9295 (at 3x): 23pt sides, options from 74pt below the
// sheet's top edge (12pt under the header), rows 74pt apart.
const styles = StyleSheet.create({
  body: { paddingHorizontal: 23, paddingTop: 12, gap: 14 },
  choices: { paddingHorizontal: 23, paddingTop: 12, gap: 5 },
  input: { ...field },
  go: { height: BUTTON_HEIGHT, borderRadius: 24, alignItems: "center", justifyContent: "center", marginTop: 4 },
  goText: buttonLabel,
});
