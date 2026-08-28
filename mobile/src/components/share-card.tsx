import * as Sharing from "expo-sharing";
import { useMemo, useRef, useState, type RefObject } from "react";
import { Alert, Share, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import type { CommunityPost } from "@/api/community";
import { createShareCardPages, ShareablePostCard } from "@/components/shareable-post-card";

/**
 * Renders the share card off-screen so `captureRef` has something real to
 * rasterise. `collapsable={false}` is required — without it Android may flatten
 * the view out of the hierarchy and the capture comes back blank.
 */
export function ShareCardSurface({
  cardRef,
  post,
}: {
  cardRef: RefObject<View | null>;
  post: CommunityPost;
}) {
  const pages = useMemo(() => createShareCardPages(post), [post]);
  return (
    <View
      pointerEvents="none"
      ref={cardRef}
      collapsable={false}
      style={{ position: "absolute", left: -10000, top: 0, width: 360 }}
    >
      <ShareablePostCard post={post} page={pages[0]} pageIndex={0} pageCount={pages.length} />
    </View>
  );
}

/**
 * Shares a post as a rendered image, falling back to text when the platform
 * cannot produce one (web, or no share sheet available). Pair with
 * `<ShareCardSurface />` — without it mounted, `cardRef` is null and every share
 * silently degrades to text, which is the bug this hook exists to prevent.
 */
export function useShareCard(post?: CommunityPost) {
  const cardRef = useRef<View>(null);
  const [exporting, setExporting] = useState(false);

  async function shareAsText() {
    if (!post) return;
    await Share.share({
      message: `${post.quote || post.body}\n\nhttps://speakup.forum/community/post/${post.id}`,
    });
  }

  async function shareCard() {
    if (!post || exporting) return;
    if (process.env.EXPO_OS === "web" || !cardRef.current) {
      await shareAsText();
      return;
    }
    try {
      setExporting(true);
      if (!(await Sharing.isAvailableAsync())) {
        await shareAsText();
        return;
      }
      const uri = await captureRef(cardRef, {
        format: "jpg",
        quality: 0.88,
        width: 1080,
        height: 1350,
        result: "tmpfile",
      });
      await Sharing.shareAsync(uri, {
        dialogTitle: "Share this SpeakUp card",
        mimeType: "image/jpeg",
        UTI: "public.jpeg",
      });
    } catch (error) {
      Alert.alert(
        "Could not export card",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setExporting(false);
    }
  }

  return { cardRef, exporting, shareCard };
}
