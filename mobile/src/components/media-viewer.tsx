import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";

/** What the viewer can show: a post's photos and videos, or a chat photo. */
export type ViewerItem = {
  kind: "photo" | "video";
  url: string;
  posterUrl?: string | null;
  width?: number | null;
  height?: number | null;
  alt?: string;
};

/**
 * Full-screen photos and videos. Swipe between them, pinch a photo to zoom
 * (iOS), and the video on screen plays with the system controls.
 */
export function MediaViewer({
  items,
  index,
  onClose,
}: {
  items: ViewerItem[];
  /** The item to open at; null keeps the viewer closed. */
  index: number | null;
  onClose: () => void;
}) {
  return (
    <Modal visible={index !== null} animationType="fade" transparent={false} statusBarTranslucent onRequestClose={onClose} supportedOrientations={["portrait"]}>
      {index !== null ? <ViewerBody items={items} start={index} onClose={onClose} /> : null}
    </Modal>
  );
}

function ViewerBody({ items, start, onClose }: { items: ViewerItem[]; start: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(start);

  return (
    <View style={styles.root}>
      <FlatList
        data={items}
        horizontal
        pagingEnabled
        initialScrollIndex={start}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item, i) => `${i}-${item.url}`}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index }) => (
          <View style={{ width, height }}>
            {item.kind === "video" ? (
              index === page ? (
                <ViewerVideo url={item.url} />
              ) : (
                <Image source={{ uri: item.posterUrl ?? undefined }} alt="" contentFit="contain" style={StyleSheet.absoluteFill} />
              )
            ) : (
              <ScrollView
                maximumZoomScale={4}
                minimumZoomScale={1}
                bouncesZoom
                centerContent
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ width, height }}
              >
                <Image source={{ uri: item.url }} alt={item.alt || "Photo"} contentFit="contain" transition={120} style={{ width, height }} />
              </ScrollView>
            )}
          </View>
        )}
      />

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={styles.close}>
          <Icon icon={Cancel01Icon} size={22} color="#FFFFFF" strokeWidth={2} />
        </Pressable>
        {items.length > 1 ? (
          <View style={styles.count}>
            <Text maxFontSizeMultiplier={1.2} style={styles.countText}>
              {page + 1}/{items.length}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ViewerVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} nativeControls contentFit="contain" style={StyleSheet.absoluteFill} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000000" },
  top: { position: "absolute", left: 16, right: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  close: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(38,38,38,0.85)" },
  count: { height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: "center", backgroundColor: "rgba(38,38,38,0.85)" },
  countText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
