import { Add01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import type { MessageMedia } from "@/api/social";
import {
  EMOJI,
  emojiAnimated,
  emojiStill,
  uploadStickerImage,
  useGiphy,
  useMyStickers,
  useRemoveSticker,
  useSaveSticker,
  type GiphyItem,
} from "@/api/stickers";
import { fieldBox } from "@/theme/field";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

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
  { id: "eish", text: "eish", bg: "#3A3A3A", fg: "#FFFFFF", tilt: 5, meaning: "oh no" },
  { id: "oh-boy", text: "oh boy", bg: "#FF8A3D", fg: "#2A1100", tilt: -3, meaning: "wow" },
  { id: "hwe", text: "hwɛ!", bg: "#C1E84B", fg: "#1D2A00", tilt: 4, meaning: "look" },
  { id: "eye-ye", text: "ɛyɛ", bg: "#2E7D32", fg: "#E8FFD9", tilt: -4, meaning: "it's fine" },
  { id: "chop-life", text: "chop life", bg: "#FFB300", fg: "#2A1700", tilt: 5, meaning: "enjoy" },
  { id: "no-wahala", text: "no wahala", bg: "#0B6E4F", fg: "#FFFFFF", tilt: -5, meaning: "no problem" },
  { id: "god-dey", text: "God dey", bg: "#FFF3D6", fg: "#6B3E00", tilt: 3, meaning: "God is there" },
  { id: "ebei", text: "ebei!", bg: "#B5179E", fg: "#FFE3F6", tilt: -6, meaning: "what!?" },
  { id: "herh", text: "herh!", bg: "#F72585", fg: "#FFFFFF", tilt: 4, meaning: "hey!" },
  { id: "omo", text: "omo", bg: "#3A0CA3", fg: "#FFD166", tilt: -3, meaning: "wow" },
  { id: "on-god", text: "on God", bg: "#1B1B1B", fg: "#FFD23F", tilt: 5, meaning: "for real" },
  { id: "me-nso", text: "me nso", bg: "#4CC9F0", fg: "#012A36", tilt: -4, meaning: "me too" },
  { id: "how-far", text: "how far?", bg: "#E63946", fg: "#FFFFFF", tilt: 3, meaning: "what's up" },
  { id: "make-we-go", text: "make we go", bg: "#06D6A0", fg: "#003326", tilt: -5, meaning: "let's go" },
  { id: "yoo", text: "yoo", bg: "#FFFFFF", fg: "#111111", tilt: 6, meaning: "okay" },
  { id: "ampa", text: "ampa", bg: "#8D5524", fg: "#FFE8D1", tilt: -3, meaning: "true" },
  { id: "ete-sen", text: "ɛte sɛn?", bg: "#118AB2", fg: "#FFFFFF", tilt: 4, meaning: "how is it?" },
  { id: "wo-ho-ye-fe", text: "wo ho yɛ fɛ", bg: "#FF5D8F", fg: "#FFFFFF", tilt: -5, meaning: "you're beautiful" },
  { id: "me-do-wo", text: "me dɔ wo", bg: "#C1121F", fg: "#FFE5E5", tilt: 4, meaning: "I love you" },
];

const byId = new Map(STICKERS.map((s) => [s.id, s]));

/** One pack sticker, at any size. Unknown ids (from a newer app) show as a plain tag. */
export function Sticker({ id, size = 120 }: { id: string; size?: number }) {
  const s = byId.get(id) ?? { id, text: id, bg: "#333", fg: "#fff", tilt: 0, meaning: "" };
  // Sized so the longest word fits on one line: "akwaaba" never breaks mid-word.
  const longest = Math.max(...s.text.split(" ").map((w) => w.length));
  const font = Math.min(size * 0.22, (size * 0.74) / (longest * 0.66));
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

/** Any sticker or GIF in a message: the pack, animated emoji, GIPHY, or someone's own. */
export function StickerMedia({ media, size = 130 }: { media: MessageMedia; size?: number }) {
  // A picture wins: picture stickers also carry a placeholder pack id for older apps.
  if (media.kind === "sticker" && media.sticker && !media.url) return <Sticker id={media.sticker} size={size - 6} />;
  if (media.kind === "gif" && media.url) {
    const ratio = media.width && media.height ? media.height / media.width : 0.75;
    const w = Math.min(240, size * 1.8);
    return (
      <Image
        source={{ uri: media.url }}
        alt="GIF"
        accessibilityLabel="GIF"
        contentFit="cover"
        autoplay
        style={{ width: w, height: Math.min(320, w * ratio), borderRadius: 16, backgroundColor: "#121212" }}
      />
    );
  }
  if (media.kind === "sticker" && media.url) {
    const custom = media.source === "custom";
    return (
      <Image
        source={{ uri: media.url }}
        alt="Sticker"
        accessibilityLabel="Sticker"
        contentFit="contain"
        autoplay
        // Made-from-a-photo stickers get rounded corners; the rest have their own shapes.
        style={{ width: size, height: size, borderRadius: custom ? size * 0.22 : 0 }}
      />
    );
  }
  return null;
}

/* ---------------------------------------------------------- the drawer ---- */

type Tab = "forooms" | "emoji" | "stickers" | "gifs" | "mine";
const TABS: { key: Tab; label: string }[] = [
  { key: "forooms", label: "forooms" },
  { key: "emoji", label: "emoji" },
  { key: "stickers", label: "stickers" },
  { key: "gifs", label: "gifs" },
  { key: "mine", label: "mine" },
];

/**
 * The sticker drawer: the Forooms pack, animated emoji, GIPHY stickers and
 * GIFs (with search), and your own tray, where you can make a sticker from a
 * photo. Tap one to send it; long-press one of yours to remove it.
 */
export function StickerSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (media: MessageMedia) => void }) {
  const [tab, setTab] = useState<Tab>("forooms");
  const pick = (media: MessageMedia) => {
    Haptics.selectionAsync().catch(() => undefined);
    onPick(media);
  };
  return (
    <PinSheet visible={visible} onClose={onClose} title="stickers" heightRatio={0.78} grabber>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.tabs}>
        {TABS.map((t) => {
          const on = t.key === tab;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                setTab(t.key);
              }}
              style={[styles.tab, on && styles.tabOn]}
            >
              <Text style={[styles.tabText, on && { color: "#000000" }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ flex: 1 }}>
        {tab === "forooms" ? <PackTab onPick={pick} /> : null}
        {tab === "emoji" ? <EmojiTab onPick={pick} /> : null}
        {tab === "stickers" || tab === "gifs" ? <GiphyTab key={tab} type={tab} onPick={pick} /> : null}
        {tab === "mine" ? <MineTab onPick={pick} /> : null}
      </View>
    </PinSheet>
  );
}

function PackTab({ onPick }: { onPick: (media: MessageMedia) => void }) {
  return (
    <ScrollView contentContainerStyle={styles.grid}>
      {STICKERS.map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          accessibilityLabel={`Send ${s.text}, ${s.meaning}`}
          onPress={() => onPick({ kind: "sticker", sticker: s.id })}
          style={({ pressed }) => [styles.cell, pressed && { transform: [{ scale: 0.94 }] }]}
        >
          <Sticker id={s.id} size={96} />
          <Text style={styles.meaning}>{s.meaning}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function EmojiTab({ onPick }: { onPick: (media: MessageMedia) => void }) {
  const [box, setBox] = useState(0);
  const cell = box ? box / 4 : 0;
  return (
    <ScrollView contentContainerStyle={styles.emojiGrid} onLayout={(e) => setBox(e.nativeEvent.layout.width - 40)}>
      {EMOJI.map((e) => (
        <Pressable
          key={e.cp}
          accessibilityRole="button"
          accessibilityLabel={`Send ${e.name}`}
          onPress={() => onPick({ kind: "sticker", source: "emoji", url: emojiAnimated(e.cp), width: 512, height: 512 })}
          style={({ pressed }) => [{ width: cell, height: cell, alignItems: "center", justifyContent: "center" }, pressed && { transform: [{ scale: 0.9 }] }]}
          disabled={!cell}
        >
          <Image source={{ uri: emojiStill(e.cp) }} alt="" contentFit="contain" style={{ width: cell * 0.72, height: cell * 0.72 }} />
        </Pressable>
      ))}
      <Text style={styles.credit}>Animated emoji by Google (Noto Emoji, CC BY 4.0)</Text>
    </ScrollView>
  );
}

function GiphyTab({ type, onPick }: { type: "stickers" | "gifs"; onPick: (media: MessageMedia) => void }) {
  const [width, setWidth] = useState(0);
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  // Search a moment after typing stops, not on every key.
  useEffect(() => {
    const t = setTimeout(() => setQ(draft), 450);
    return () => clearTimeout(t);
  }, [draft]);
  const results = useGiphy(type, q, true);
  const items = results.data?.pages.flatMap((p) => p.items) ?? [];
  const columns = type === "gifs" ? 2 : 3;
  const cell = Math.max(0, (width - 40 - (columns - 1) * 8) / columns);

  function send(item: GiphyItem) {
    onPick(
      type === "gifs"
        ? { kind: "gif", url: item.url, width: item.width, height: item.height }
        : { kind: "sticker", source: "giphy", url: item.url, width: item.width, height: item.height },
    );
  }

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.searchRow}>
        <Icon icon={Search01Icon} size={18} color={pin.muted} strokeWidth={1.9} />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={type === "gifs" ? "search GIFs" : "search stickers"}
          placeholderTextColor={pin.muted}
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={type === "gifs" ? "Search GIFs" : "Search stickers"}
          style={styles.searchInput}
        />
      </View>
      {results.isError ? (
        <Text style={styles.empty}>{errorText(results.error, "GIF search isn't working right now.")}</Text>
      ) : results.isPending ? (
        <ActivityIndicator color={pin.muted} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={items}
          key={type}
          numColumns={columns}
          keyExtractor={(i) => i.id}
          columnWrapperStyle={{ gap: 8 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 30 }}
          onEndReachedThreshold={0.6}
          onEndReached={() => results.hasNextPage && !results.isFetchingNextPage && results.fetchNextPage()}
          ListEmptyComponent={<Text style={styles.empty}>nothing found. try another word.</Text>}
          ListFooterComponent={<Text style={styles.credit}>Powered by GIPHY</Text>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Send ${item.title || (type === "gifs" ? "GIF" : "sticker")}`}
              onPress={() => send(item)}
              style={({ pressed }) => [pressed && { opacity: 0.8 }]}
            >
              <Image
                source={{ uri: item.preview }}
                alt=""
                contentFit={type === "gifs" ? "cover" : "contain"}
                autoplay
                style={{ width: cell, height: type === "gifs" ? cell * 0.75 : cell, borderRadius: type === "gifs" ? 14 : 0, backgroundColor: type === "gifs" ? "#121212" : "transparent" }}
              />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function MineTab({ onPick }: { onPick: (media: MessageMedia) => void }) {
  const toast = useToast();
  const [box, setBox] = useState(0);
  const mine = useMyStickers();
  const save = useSaveSticker();
  const remove = useRemoveSticker();
  const [making, setMaking] = useState(false);
  const cell = Math.max(0, (box - 2 * 10) / 3);

  async function make() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (result.canceled) return;
    setMaking(true);
    try {
      const file = await uploadStickerImage(result.assets[0].uri);
      await save.mutateAsync({ ...file, source: "custom" });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      toast({ title: "Sticker made", detail: "It's in your tray. Tap it to send.", tone: "success" });
    } catch (e) {
      toast({ title: "Couldn't make the sticker", detail: errorText(e), tone: "error" });
    } finally {
      setMaking(false);
    }
  }

  function confirmRemove(id: string) {
    Alert.alert("Remove this sticker?", "It comes out of your tray. Chats you sent it in keep it.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => remove.mutate(id) },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.mineGrid} onLayout={(e) => setBox(e.nativeEvent.layout.width - 40)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Make a sticker from a photo"
        disabled={making}
        onPress={make}
        style={({ pressed }) => [styles.make, { width: cell, height: cell }, pressed && { opacity: 0.8 }]}
      >
        {making ? <ActivityIndicator color={pin.text} /> : <Icon icon={Add01Icon} size={26} color={pin.text} strokeWidth={2} />}
        <Text style={styles.makeText}>{making ? "making…" : "make one"}</Text>
      </Pressable>
      {(mine.data ?? []).map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          accessibilityLabel="Send this sticker"
          accessibilityHint="Long press to remove it from your tray"
          onPress={() => onPick({ kind: "sticker", source: s.source, url: s.url, width: s.width, height: s.height })}
          onLongPress={() => confirmRemove(s.id)}
          delayLongPress={350}
          style={({ pressed }) => [pressed && { transform: [{ scale: 0.94 }] }]}
        >
          <Image
            source={{ uri: s.source === "emoji" ? s.url.replace("/512.webp", "/emoji.svg") : s.url }}
            alt=""
            contentFit="contain"
            autoplay
            style={{ width: cell, height: cell, borderRadius: s.source === "custom" ? cell * 0.22 : 0 }}
          />
        </Pressable>
      ))}
      {!mine.isPending && !mine.data?.length ? (
        <Text style={[styles.empty, { width: "100%" }]}>make a sticker from a photo, or long-press a sticker in any chat to save it here.</Text>
      ) : null}
    </ScrollView>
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
  tabs: { gap: 8, paddingHorizontal: 20, paddingBottom: 12 },
  tab: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  tabOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  tabText: { color: pin.text, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 22, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 30 },
  cell: { width: "31%", alignItems: "center", gap: 8 },
  meaning: { color: pin.muted, fontSize: 12 },
  emojiGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 20, paddingBottom: 30 },
  mineGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 20, paddingBottom: 30 },
  make: { alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 22, borderCurve: "continuous", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626", borderStyle: "dashed" },
  makeText: { color: pin.text, fontFamily: "TitanOne", fontSize: 13, lineHeight: 17 },
  searchRow: { ...fieldBox, flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 20, marginBottom: 12, paddingVertical: 0 },
  searchInput: { flex: 1, color: pin.text, fontSize: 17, paddingVertical: 12 },
  empty: { color: pin.muted, fontSize: 14, lineHeight: 20, textAlign: "center", paddingHorizontal: 28, marginTop: 30 },
  credit: { width: "100%", color: "#6B6B6B", fontSize: 11, textAlign: "center", marginTop: 14 },
});
