import * as Sharing from "expo-sharing";

import { useRef, useState, type RefObject } from "react";
import { Share, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import {
  SHARE_CARD_SIZE,
  ShareablePostCard,
  firstCardText,
  type ShareablePost,
  type ShareFormat,
} from "@/components/shareable-post-card";
import { errorText, useToast } from "@/components/toast";

/**
 * The public link that travels with a shared post.
 *
 * Nothing resolves at this address yet — confirm the domain and ship the web
 * route before telling anyone to share. Set EXPO_PUBLIC_WEB_URL to point it
 * somewhere real.
 */
const WEB_BASE = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";
export const postUrl = (id: string) => `${WEB_BASE}/post/${id}`;

/**
 * Renders the share cards off-screen so `captureRef` has something real to
 * rasterise. `collapsable={false}` is required — without it Android may flatten
 * the view out of the hierarchy and the capture comes back blank.
 *
 * Pass `storyRef` to also render the 9:16 Story version.
 */
export function ShareCardSurface({
  cardRef,
  storyRef,
  post,
}: {
  cardRef: RefObject<View | null>;
  storyRef?: RefObject<View | null>;
  post: ShareablePost;
}) {
  const link = postUrl(post.id);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", left: -10000, top: 0 }}
    >
      <View ref={cardRef} collapsable={false}>
        <ShareablePostCard post={post} link={link} format="post" />
      </View>
      {storyRef ? (
        <View ref={storyRef} collapsable={false}>
          <ShareablePostCard post={post} link={link} format="story" />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Shares a post as a rendered image, falling back to text when the platform
 * cannot produce one (web, or no share sheet available). Pair with
 * `<ShareCardSurface />` — without it mounted, the refs are null and every share
 * silently degrades to text, which is the bug this hook exists to prevent.
 */
export function useShareCard(post?: ShareablePost) {
  const toast = useToast();
  const cardRef = useRef<View>(null);
  const storyRef = useRef<View>(null);
  const [exportingFormat, setExportingFormat] = useState<ShareFormat | null>(null);

  async function shareAsText() {
    if (!post) return;
    await Share.share({
      message: `${post.quote || firstCardText(post.body)}\n\n${postUrl(post.id)}`,
    });
  }

  /**
   * `withLink`: the card image and the post's link together, so people see
   * the art and can still tap through to the post on the website.
   */
  async function share(format: ShareFormat, withLink = false) {
    if (!post || exportingFormat) return;
    const ref = format === "story" ? storyRef : cardRef;
    if (process.env.EXPO_OS === "web" || !ref.current) {
      await shareAsText();
      return;
    }
    try {
      setExportingFormat(format);
      if (!(await Sharing.isAvailableAsync())) {
        await shareAsText();
        return;
      }
      const uri = await captureRef(ref, {
        format: "jpg",
        quality: 0.9,
        ...SHARE_CARD_SIZE[format].pixels,
        result: "tmpfile",
      });
      if (withLink && process.env.EXPO_OS === "ios") {
        // iOS hands both on: apps that take a picture with a caption (WhatsApp,
        // Messages, Instagram DMs…) get the card and the link in one go.
        await Share.share({ url: uri, message: `${post.quote || firstCardText(post.body)}\n\n${postUrl(post.id)}` });
        return;
      }
      await Sharing.shareAsync(uri, {
        dialogTitle: format === "story" ? "Share to your Story" : "Share this forooms card",
        mimeType: "image/jpeg",
        UTI: "public.jpeg",
      });
    } catch (error) {
      toast({ title: "Could not export card", detail: errorText(error), tone: "error" });
    } finally {
      setExportingFormat(null);
    }
  }

  return {
    cardRef,
    storyRef,
    exporting: exportingFormat !== null,
    exportingFormat,
    shareCard: () => share("post"),
    shareCardWithLink: () => share("post", true),
    shareStory: () => share("story"),
  };
}
