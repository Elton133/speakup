import { Download04Icon, SentIcon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import * as Sharing from "expo-sharing";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { captureScreen } from "react-native-view-shot";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { PinSheet } from "@/components/pin-sheet";
import { ScreenCapture } from "@/lib/optional-native";
import { pin } from "@/theme/pin";

/**
 * When someone screenshots the app, offer to share it — the screenshot framed
 * with the SpeakUp mark, then Share and Save. Inactive on builds without
 * expo-screen-capture (see lib/optional-native).
 */
export function ScreenshotShare() {
  const { width, height } = useWindowDimensions();
  const [uri, setUri] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!ScreenCapture) return;
    const subscription = ScreenCapture.addScreenshotListener(() => {
      // Capture after the system's own screenshot animation has passed.
      setTimeout(() => {
        captureScreen({ format: "jpg", quality: 0.85, result: "tmpfile" })
          .then((file) => {
            setUri(file);
            setOpen(true);
          })
          .catch(() => undefined);
      }, 400);
    });
    return () => subscription.remove();
  }, []);

  const frameWidth = Math.min(width * 0.52, 240);
  const frameHeight = frameWidth * (height / width);

  function share() {
    if (!uri) return;
    Sharing.shareAsync(uri, { mimeType: "image/jpeg", UTI: "public.jpeg" }).catch(() => undefined);
  }

  return (
    <PinSheet visible={open} onClose={() => setOpen(false)} header={false} grabber>
      <View style={styles.frameWrap}>
        <View style={styles.frame}>
          {uri ? (
            <Image
              source={{ uri }}
              alt="Your screenshot"
              contentFit="cover"
              style={{ width: frameWidth, height: frameHeight, borderRadius: 18 }}
            />
          ) : null}
          <View style={styles.band}>
            <BrandMark size={28} />
          </View>
        </View>
      </View>

      <View style={styles.divider} />
      <Text accessibilityRole="header" style={styles.title}>
        Share screenshot
      </Text>
      <View style={styles.row}>
        {[
          { label: "Share", icon: SentIcon, bg: "#EC5800" },
          // iOS's share sheet carries "Save Image"; this opens it for that.
          { label: "Save", icon: Download04Icon, bg: pin.fill },
        ].map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={`${item.label} screenshot`}
            onPress={share}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
          >
            <View style={[styles.tile, { backgroundColor: item.bg }]}>
              <Icon icon={item.icon} size={28} color="#FFFFFF" strokeWidth={1.7} />
            </View>
            <Text style={styles.label}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  frameWrap: { alignItems: "center", paddingTop: 20, paddingBottom: 24 },
  frame: {
    padding: 10,
    paddingBottom: 0,
    borderRadius: 26,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
    overflow: "hidden",
  },
  band: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "#3A3A36" },
  title: {
    color: pin.text,
    fontSize: 17,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
  },
  row: { flexDirection: "row", justifyContent: "center", gap: 28, paddingBottom: 12 },
  item: { alignItems: "center", gap: 8 },
  tile: {
    width: 60,
    height: 60,
    borderRadius: 18,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  label: { color: pin.text, fontSize: 13, fontWeight: "500" },
});
