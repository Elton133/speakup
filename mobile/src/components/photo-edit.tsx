import { Camera01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, StyleSheet, type ViewStyle } from "react-native";
import { Icon } from "@/components/icon";
import { errorText, useToast } from "@/components/toast";
import { uploadImage } from "@/api/media";

type Kind = "avatar" | "cover";

const LABEL: Record<Kind, string> = { avatar: "profile photo", cover: "cover photo" };
/** Square for profile photos, a wide banner for covers. */
const ASPECT: Record<Kind, [number, number]> = { avatar: [1, 1], cover: [3, 1] };

/**
 * Change or remove a forum's or channel's profile photo or cover. The chosen
 * photo is cropped, shrunk and compressed on the phone (see `uploadImage`)
 * before it's uploaded, then `save` stores the new URL (or null to remove).
 */
export function usePhotoChange(kind: Kind, hasPhoto: boolean, save: (url: string | null) => Promise<unknown>) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: ASPECT[kind],
      quality: 1, // compressed once, by uploadImage, not twice
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    setBusy(true);
    try {
      const url = await uploadImage({ uri: asset.uri, width: asset.width, kind });
      await save(url);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      toast({ title: `Couldn't update the ${LABEL[kind]}`, detail: errorText(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await save(null);
    } catch (e) {
      toast({ title: `Couldn't remove the ${LABEL[kind]}`, detail: errorText(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  function open() {
    if (busy) return;
    const title = hasPhoto ? `Change ${LABEL[kind]}` : `Add ${LABEL[kind]}`;
    if (!hasPhoto) {
      void pick();
      return;
    }
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, options: ["Choose a photo", "Remove photo", "Cancel"], destructiveButtonIndex: 1, cancelButtonIndex: 2, userInterfaceStyle: "dark" },
        (i) => {
          if (i === 0) void pick();
          if (i === 1) void remove();
        },
      );
    } else {
      Alert.alert(title, undefined, [
        { text: "Choose a photo", onPress: () => void pick() },
        { text: "Remove photo", style: "destructive", onPress: () => void remove() },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  }

  return { busy, open, pick };
}

/** The small round camera button owners see on a cover or profile photo. */
export function PhotoEditButton({
  label,
  busy,
  onPress,
  style,
}: {
  label: string;
  busy: boolean;
  onPress: () => void;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.button, style, pressed && { opacity: 0.75 }]}
    >
      {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Icon icon={Camera01Icon} size={18} color="#FFFFFF" strokeWidth={1.8} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.35)",
  },
});
