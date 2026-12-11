import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { me } from "@/data/mock-social";
import { useToast } from "@/components/toast";
import { pin, tileColors } from "@/theme/pin";
import { goBack } from "@/lib/navigation";

const ORANGE = "#EC5800";
const SWATCHES = tileColors.map((item) => item.bg);

export default function EditProfileScreen() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(me.name);
  const [handle, setHandle] = useState(me.handle);
  const [bio, setBio] = useState(me.bio);
  const [color, setColor] = useState(me.color);
  function save() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    toast({ title: "Profile updated", tone: "success" });
    goBack();
  }
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader
        title="Edit profile"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save"
            hitSlop={8}
            onPress={save}
            style={({ pressed }) => [styles.save, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.saveLabel}>Save</Text>
          </Pressable>
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 22 }}
      >
        <View style={{ alignItems: "center", gap: 16, paddingTop: 8 }}>
          <PinAvatar name={name || me.name} color={color} size={96} />
          <View style={styles.swatches}>
            {SWATCHES.map((item) => {
              const selected = color === item;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityLabel={`Profile colour ${item}`}
                  accessibilityState={{ checked: selected }}
                  hitSlop={4}
                  onPress={() => setColor(item)}
                  style={[styles.swatchRing, selected && { borderColor: pin.text }]}
                >
                  <View style={[styles.swatch, { backgroundColor: item }]} />
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field
          label="Name"
          value={name}
          onChangeText={setName}
          maxLength={40}
          textContentType="name"
          autoComplete="name"
          autoCapitalize="words"
          returnKeyType="next"
        />
        <Field
          label="Username"
          value={handle}
          onChangeText={(value) => setHandle(value.replace(/\s/g, "").toLowerCase())}
          maxLength={24}
          prefix="@"
          textContentType="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="next"
        />
        <Field
          label="Bio"
          value={bio}
          onChangeText={setBio}
          maxLength={160}
          multiline
          autoCapitalize="sentences"
        />
        <Text style={styles.note}>
          Your name, bio and profile colour are public. You can still post anonymously whenever you
          need to.
        </Text>
      </ScrollView>
    </View>
  );
}

function Field({
  label,
  prefix,
  multiline,
  ...props
}: TextInputProps & {
  label: string;
  prefix?: string;
  multiline?: boolean;
  value: string;
  onChangeText: (value: string) => void;
  maxLength: number;
}) {
  return (
    <View style={{ gap: 7 }}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.field,
          multiline
            ? { minHeight: 120, paddingVertical: 12, alignItems: "flex-start" }
            : { minHeight: 50, alignItems: "center" },
        ]}
      >
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          accessibilityLabel={label}
          {...props}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          placeholderTextColor={pin.muted}
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          style={[styles.input, { minHeight: multiline ? 96 : 48 }]}
        />
      </View>
      <Text style={styles.counter}>
        {props.value.length}/{props.maxLength}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  save: {
    height: 34,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  saveLabel: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  swatches: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  swatchRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  swatch: { width: 30, height: 30, borderRadius: 15 },
  label: { color: pin.text, fontSize: 13, fontWeight: "500", marginLeft: 6 },
  field: {
    paddingHorizontal: 16,
    flexDirection: "row",
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  prefix: { color: pin.muted, fontSize: 16 },
  input: {
    flex: 1,
    padding: 0,
    color: pin.text,
    fontFamily: "GoogleSansFlex",
    fontSize: 16,
  },
  counter: { alignSelf: "flex-end", color: pin.muted, fontSize: 12, marginRight: 6 },
  note: { color: pin.muted, fontSize: 13, lineHeight: 18, textAlign: "center", paddingHorizontal: 16 },
});
