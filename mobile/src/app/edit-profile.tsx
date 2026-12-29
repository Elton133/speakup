import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PhotoEditButton, usePhotoChange } from "@/components/photo-edit";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { api } from "@/lib/api-client";
import { pin, tileColors } from "@/theme/pin";
import { goBack } from "@/lib/navigation";

const ORANGE = "#EC5800";
const SWATCHES = tileColors.map((item) => item.bg);

export default function EditProfileScreen() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();
  // Starts from the signed-in account, not sample data.
  const [name, setName] = useState(user?.displayName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [color, setColor] = useState(user?.avatarColor ?? SWATCHES[0]!);
  const [saving, setSaving] = useState(false);
  // The photo saves on its own as soon as it's uploaded (or removed), apart
  // from the name and bio, which wait for Save.
  const photo = usePhotoChange("avatar", Boolean(user?.avatarUrl), async (avatarUrl) => {
    await api("/users/me", { method: "PATCH", data: { avatarUrl } });
    await refreshUser();
  });

  async function save() {
    if (saving) return;
    if (!name.trim()) {
      toast({ title: "Add your name", tone: "error" });
      return;
    }
    setSaving(true);
    try {
      // Names and bios are screened like posts on the server.
      await api("/users/me", { method: "PATCH", data: { displayName: name.trim(), bio: bio.trim(), avatarColor: color } });
      await refreshUser();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast({ title: "Profile updated", tone: "success" });
      goBack();
    } catch (e) {
      toast({ title: "Couldn't save", detail: errorText(e), tone: "error" });
    } finally {
      setSaving(false);
    }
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
            <Text style={styles.saveLabel}>{saving ? "Saving…" : "Save"}</Text>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={user?.avatarUrl ? "Change profile photo" : "Add profile photo"}
            onPress={photo.open}
          >
            <PinAvatar name={name || user?.displayName || ""} color={color} url={user?.avatarUrl} size={96} />
            <PhotoEditButton
              label={user?.avatarUrl ? "Change profile photo" : "Add profile photo"}
              busy={photo.busy}
              onPress={photo.open}
              style={{ right: -2, bottom: -2 }}
            />
          </Pressable>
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
        {/* Usernames can't be changed through the API yet, so this one is read-only. */}
        <Field
          label="Username"
          value={user?.handle ?? ""}
          onChangeText={() => undefined}
          editable={false}
          maxLength={24}
          prefix="@"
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
          Your name, photo, bio and profile colour are public. Your username can&apos;t be changed yet. You can
          still post anonymously whenever you need to.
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
    minWidth: 64,
    paddingVertical: 8,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  // An explicit line height keeps the label optically centred: the app font's
  // ascender and descender aren't symmetric, so a fixed-height box sat it low.
  saveLabel: { color: "#FFFFFF", fontSize: 15, lineHeight: 18, fontWeight: "600", textAlign: "center", includeFontPadding: false },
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
