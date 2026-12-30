import { Image } from "expo-image";
import { Platform, View, type ViewProps } from "react-native";
import type { ApiPost } from "@/api/types";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { CardBackdrop } from "@/components/card-backdrop";
import { cardFor } from "@/theme/cards";

/**
 * What the share card needs, and nothing else.
 *
 * Deliberately its own type rather than `ApiPost`: this card is rasterised and
 * leaves the app as an image, so the set of fields that can reach it should be
 * small enough to read in one go.
 */
export type ShareablePost = {
  id: string;
  body: string;
  quote?: string;
  topic: string | null;
  /** A scripture reference or line, set in serif italic. */
  scripture?: string | null;
  /** The post's first photo (or video poster), shown full-bleed. */
  photoUrl?: string | null;
  /**
   * Null when the post is anonymous. The card renders "Shared anonymously"
   * rather than inventing a name — see `toShareablePost`.
   */
  authorName: string | null;
};

/** "post" is the 4:5 feed image; "story" is 9:16 for Instagram/WhatsApp Stories. */
export type ShareFormat = "post" | "story";

/** Point size each card renders at, and the pixel size it is captured at. */
export const SHARE_CARD_SIZE = {
  post: { width: 360, height: 450, pixels: { width: 1080, height: 1350 } },
  story: { width: 360, height: 640, pixels: { width: 1080, height: 1920 } },
} as const;

/**
 * The ONLY way to build a share card's input.
 *
 * The author is dropped here, at the boundary, rather than at the render site.
 * A share card becomes a PNG in someone else's camera roll: a name printed on
 * one cannot be taken back, so the identity must not reach the renderer at all.
 */
export function toShareablePost(post: ApiPost): ShareablePost {
  const visual = post.media.find((m) => m.kind === "photo" || m.posterUrl);
  return {
    id: post.id,
    body: post.body,
    topic: post.topic,
    scripture: post.scripture,
    photoUrl: visual ? (visual.kind === "photo" ? visual.url : visual.posterUrl) : null,
    authorName: post.isAnonymous ? null : (post.author?.displayName ?? null),
  };
}

/** A text series (cards split by a line of only "---") shares its first card. */
export function firstCardText(body: string) {
  const first = body
    .split(/\n\s*---\s*\n/)
    .map((part) => part.trim())
    .find(Boolean);
  return first ?? body.trim();
}

/** Keeps the quote readable at a glance: long posts are cut at a word. */
function clip(text: string, limit: number) {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const space = cut.lastIndexOf(" ");
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

function quoteSize(length: number, story: boolean) {
  const base = length > 220 ? 21 : length > 150 ? 24 : length > 90 ? 28 : length > 45 ? 32 : 36;
  return story ? base + 2 : base;
}

const SERIF = Platform.select({ ios: "Georgia", android: "serif", default: "serif" });
const ORANGE = "#EC5800";

type ShareablePostCardProps = ViewProps & {
  post: ShareablePost;
  /** The public link printed in the footer. */
  link: string;
  format?: ShareFormat;
};

/**
 * The image a shared post becomes. Built to work as an ad outside the app: a
 * dark card with a soft orange glow, the post as a big quote, and a footer
 * that says where the conversation lives.
 */
export function ShareablePostCard({
  post,
  link,
  format = "post",
  style,
  ...viewProps
}: ShareablePostCardProps) {
  const story = format === "story";
  const size = SHARE_CARD_SIZE[format];
  const text = clip(post.quote || firstCardText(post.body), story ? 300 : 240);
  const fontSize = quoteSize(text.length, story);
  const color = cardFor(post);
  const photo = post.photoUrl ?? null;
  const shortLink = link.replace(/^https?:\/\//, "");
  const pad = story ? 28 : 24;

  const quote = (fg: string, shadow: boolean) => (
    <View style={{ gap: 14 }}>
      <Text
        style={{
          color: fg,
          fontSize,
          lineHeight: Math.round(fontSize * 1.18),
          fontWeight: "700",
          letterSpacing: -0.3,
          textShadowColor: shadow ? "rgba(0,0,0,.45)" : "transparent",
          textShadowOffset: { width: 0, height: 1 },
          textShadowRadius: shadow ? 8 : 0,
        }}
      >
        “{text}”
      </Text>
      {post.scripture ? (
        <Text
          style={{
            color: fg,
            opacity: 0.88,
            fontFamily: SERIF,
            fontStyle: "italic",
            fontWeight: "400",
            fontSize: 16,
            lineHeight: 21,
          }}
        >
          {post.scripture}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View
      {...viewProps}
      accessibilityLabel={`forooms post: ${text}`}
      style={[
        {
          width: size.width,
          height: size.height,
          backgroundColor: "#0B0A09",
          overflow: "hidden",
        },
        style,
      ]}
    >
      {/* Soft orange glow from the top corner, fading into the dark. */}
      <View
        style={{
          position: "absolute",
          inset: 0,
          experimental_backgroundImage:
            "radial-gradient(circle at 85% 0%, rgba(236,88,0,.55) 0%, rgba(236,88,0,.16) 38%, rgba(11,10,9,0) 70%)",
        }}
      />
      <View
        style={{
          position: "absolute",
          inset: 0,
          experimental_backgroundImage:
            "radial-gradient(circle at 0% 100%, rgba(236,88,0,.22) 0%, rgba(11,10,9,0) 55%)",
        }}
      />

      <View
        style={{
          flex: 1,
          paddingHorizontal: pad,
          // Stories keep clear of the Instagram/WhatsApp chrome at both ends.
          paddingTop: story ? 64 : pad,
          paddingBottom: story ? 56 : 20,
          gap: story ? 22 : 16,
        }}
      >
        {/* Header: topic chip, and on stories the logo up top. */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View
            style={{
              paddingHorizontal: 12,
              height: 28,
              borderRadius: 14,
              justifyContent: "center",
              backgroundColor: "rgba(255,255,255,.1)",
              borderWidth: 1,
              borderColor: "rgba(255,255,255,.18)",
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "600", letterSpacing: 0.2 }}>
              {post.topic ? `#${post.topic}` : "forooms"}
            </Text>
          </View>
          {story ? <BrandMark size={26} /> : null}
        </View>

        {/* The quote: over the photo, or on the post's tile colour. */}
        <View
          style={{
            flex: 1,
            borderRadius: 24,
            borderCurve: "continuous",
            overflow: "hidden",
            backgroundColor: photo ? "#121212" : color.bg,
            justifyContent: photo ? "flex-end" : "center",
            padding: story ? 26 : 22,
          }}
        >
          {photo ? (
            <>
              <Image
                alt=""
                source={{ uri: photo }}
                contentFit="cover"
                style={{ position: "absolute", inset: 0 }}
              />
              <View
                style={{
                  position: "absolute",
                  inset: 0,
                  experimental_backgroundImage:
                    "linear-gradient(to bottom, rgba(0,0,0,0) 20%, rgba(0,0,0,.45) 55%, rgba(0,0,0,.86) 100%)",
                }}
              />
            </>
          ) : (
            <CardBackdrop card={color} />
          )}
          {quote(photo ? "#FFFFFF" : color.fg, true)}
        </View>

        {/* Author */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 18, height: 2, borderRadius: 1, backgroundColor: ORANGE }} />
          <Text numberOfLines={1} style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "600" }}>
            {post.authorName ?? "Shared anonymously"}
          </Text>
        </View>

        {/* Footer */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingTop: 14,
            borderTopWidth: 1,
            borderTopColor: "rgba(255,255,255,.14)",
          }}
        >
          {story ? null : <BrandMark size={24} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "600" }}>
              Join the conversation on forooms
            </Text>
            <Text numberOfLines={1} style={{ color: ORANGE, fontSize: 12, fontWeight: "500" }}>
              {shortLink}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
