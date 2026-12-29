import * as Haptics from "expo-haptics";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { PinSheet } from "@/components/pin-sheet";
import { pin } from "@/theme/pin";

/**
 * The Forooms sticker pack: Ghanaian everyday words, set in Titan One. Drawn
 * in code (no image files), so new ones ship with an update. The ids must
 * match STICKER_IDS on the server.
 */
export const STICKERS: { id: string; text: string; bg: string; fg: string; tilt: number; meaning: string }[] = [
  { id: "chale", text: "chale!", bg: "#EC5800", fg: "#FFF4E8", tilt: -6, meaning: "friend" },
  { id: "ei", text: "ei!", bg: "#FFD23F", fg: "#2A1A00", tilt: 5, meaning: "surprise" },
  { id: "akwaaba", text: "akwaaba", bg: "#1E8C5A", fg: "#FFE66B", tilt: -3, meaning: "welcome" },
  { id: "medaase", text: "medaase", bg: "#7B4BFF", fg: "#FFFFFF", tilt: 4, meaning: "thank you" },
  { id: "ayekoo", text: "ayekoo!", bg: "#D9485F", fg: "#FFF0F2", tilt: -5, meaning: "well done" },
  { id: "abeg", text: "abeg", bg: "#2D6CDF", fg: "#FFFFFF", tilt: 6, meaning: "please" },
  { id: "we-move", text: "we move", bg: "#111111", fg: "#EC5800", tilt: -4, meaning: "keep going" },
  { id: "sharp-sharp", text: "sharp sharp", bg: "#00A6A6", fg: "#FFFFFF", tilt: 3, meaning: "right away" },
  { id: "small-small", text: "small small", bg: "#F4E3C1", fg: "#5A3A12", tilt: -6, meaning: "slowly" },
  { id: "eish", text: "eish", bg: "#5A5A55", fg: "#FFFFFF", tilt: 5, meaning: "oh no" },
  { id: "oh-boy", text: "oh boy", bg: "#FF8A3D", fg: "#2A1100", tilt: -3, meaning: "wow" },
  { id: "hwe", text: "hwɛ!", bg: "#C1E84B", fg: "#1D2A00", tilt: 4, meaning: "look" },
];

const byId = new Map(STICKERS.map((s) => [s.id, s]));

/** One sticker, at any size. Unknown ids (from a newer app) show as a plain tag. */
export function Sticker({ id, size = 120 }: { id: string; size?: number }) {
  const s = byId.get(id) ?? { id, text: id, bg: "#333", fg: "#fff", tilt: 0, meaning: "" };
  const font = size * (s.text.length > 8 ? 0.17 : 0.22);
  return (
    <View
      accessible
      accessibilityLabel={`Sticker: ${s.text}${s.meaning ? `, ${s.meaning}` : ""}`}
      style={[
        styles.sticker,
        { minWidth: size, paddingHorizontal: size * 0.12, paddingVertical: size * 0.1, borderRadius: size * 0.22, backgroundColor: s.bg, transform: [{ rotate: `${s.tilt}deg` }] },
      ]}
    >
      <Text maxFontSizeMultiplier={1} style={[styles.text, { color: s.fg, fontSize: font, lineHeight: font * 1.2 }]}>
        {s.text}
      </Text>
    </View>
  );
}

/** The sticker drawer: tap one to send it. */
export function StickerSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (id: string) => void }) {
  return (
    <PinSheet visible={visible} onClose={onClose} title="stickers" heightRatio={0.72} grabber>
      <ScrollView contentContainerStyle={styles.grid}>
        {STICKERS.map((s) => (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={`Send ${s.text}`}
            onPress={() => {
              Haptics.selectionAsync().catch(() => undefined);
              onPick(s.id);
            }}
            style={({ pressed }) => [styles.cell, pressed && { transform: [{ scale: 0.94 }] }]}
          >
            <Sticker id={s.id} size={96} />
            <Text style={styles.meaning}>{s.meaning}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  sticker: {
    alignItems: "center",
    justifyContent: "center",
    borderCurve: "continuous",
    borderWidth: 3,
    borderColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  text: { fontFamily: "TitanOne", textAlign: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 22, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 30 },
  cell: { width: "31%", alignItems: "center", gap: 8 },
  meaning: { color: pin.muted, fontSize: 12 },
});
