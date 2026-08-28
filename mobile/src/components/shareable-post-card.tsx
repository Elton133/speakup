/* eslint-disable @typescript-eslint/no-require-imports -- Metro requires static bundled assets. */
import { Image, type ImageSource } from "expo-image";
import { View, type ViewProps } from "react-native";
import type { CommunityPost } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { palette, radius, spacing, type } from "@/theme";

export type ShareCardPage = { main?: string; supporting?: string };

const IMAGE_BACKGROUNDS: ImageSource[] = [
  require("@/assets/brand/carry-the-light.png"),
  require("@/assets/brand/share-the-light.png"),
  require("@/assets/brand/step-into-light.png"),
];
const COLOR_BACKGROUNDS = [
  { background: "#F4F1EA", foreground: palette.ink },
  { background: "#DDD6CA", foreground: palette.ink },
  { background: "#C9C0B2", foreground: palette.ink },
  { background: "#E8E2D8", foreground: palette.ink },
] as const;

function splitText(text: string, limit: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let chunk = "";
  for (const word of words) {
    const next = chunk ? `${chunk} ${word}` : word;
    if (next.length > limit && chunk) {
      chunks.push(chunk);
      chunk = word;
    } else chunk = next;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

export function createShareCardPages(post: CommunityPost): ShareCardPage[] {
  const main = splitText(post.quote || post.body, post.quote ? 320 : 350);
  const supporting = post.quote ? splitText(post.body, 250) : [];
  const pages: ShareCardPage[] = main.map((text) => ({ main: text }));
  if (supporting.length) {
    const lastMain = pages.at(-1);
    if ((lastMain?.main?.length ?? 0) <= 170 && supporting[0].length <= 170) {
      lastMain!.supporting = supporting.shift();
    }
    pages.push(...supporting.map((text) => ({ supporting: text })));
  }
  return pages.length ? pages : [{ main: "A thought is coming to light." }];
}

function seedFromId(id: string) {
  return [...id].reduce((total, character) => total + character.charCodeAt(0), 0);
}

type ShareablePostCardProps = ViewProps & {
  post: CommunityPost;
  page: ShareCardPage;
  pageIndex: number;
  pageCount: number;
};

export function ShareablePostCard({
  post,
  page,
  pageIndex,
  pageCount,
  style,
  ...viewProps
}: ShareablePostCardProps) {
  const seed = seedFromId(post.id);
  const useImage = pageIndex < IMAGE_BACKGROUNDS.length;
  const image = IMAGE_BACKGROUNDS[(seed + pageIndex) % IMAGE_BACKGROUNDS.length];
  const color = COLOR_BACKGROUNDS[(seed + pageIndex) % COLOR_BACKGROUNDS.length];
  const foreground = useImage ? palette.white : color.foreground;
  const mainLength = page.main?.length ?? 0;
  const mainSize = mainLength > 250 ? 22 : mainLength > 170 ? 25 : mainLength > 100 ? 29 : 34;

  return (
    <View
      {...viewProps}
      style={[
        {
          width: "100%",
          aspectRatio: 4 / 5,
          borderRadius: radius.lg,
          borderCurve: "continuous",
          backgroundColor: useImage ? palette.ink : color.background,
          overflow: "hidden",
        },
        style,
      ]}
    >
      {useImage ? (
        <>
          <Image
            alt=""
            source={image}
            contentFit="cover"
            style={{ position: "absolute", inset: 0 }}
          />
          <View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(34,27,20,.06)" }} />
          <View
            style={{
              position: "absolute",
              inset: 0,
              experimental_backgroundImage:
                "linear-gradient(to bottom, rgba(20,17,14,.34), rgba(20,17,14,.04) 32%, rgba(20,17,14,.18) 64%, rgba(20,17,14,.62))",
            }}
          />
        </>
      ) : (
        <DecorativeRings color={foreground} />
      )}

      <View style={{ flex: 1, padding: 18, justifyContent: "space-between", gap: 12 }}>
        <ProfileHeader post={post} foreground={foreground} />

        <View
          style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
        >
          <Text
            style={{
              color: foreground,
              fontSize: 11,
              lineHeight: 14,
              fontWeight: "700",
              letterSpacing: 1.15,
            }}
          >
            {post.topic.toUpperCase()}
          </Text>
          <Text style={[type.caption, { color: foreground, opacity: 0.66, fontSize: 10 }]}>
            {pageIndex + 1} / {pageCount}
          </Text>
        </View>

        <View style={{ flex: 1, justifyContent: "center", gap: spacing.md, paddingVertical: 8 }}>
          {page.main ? (
            <Text
              selectable
              style={{
                fontFamily: "Flexing",
                color: foreground,
                fontSize: mainSize,
                lineHeight: mainSize * 1.14,
                letterSpacing: -0.35,
                textShadowColor: useImage ? "rgba(0,0,0,.22)" : "transparent",
                textShadowOffset: { width: 0, height: 1 },
                textShadowRadius: 6,
              }}
            >
              “{page.main}”
            </Text>
          ) : null}
          {page.supporting ? (
            <Text
              selectable
              style={{ color: foreground, opacity: 0.86, fontSize: 15, lineHeight: 21 }}
            >
              {page.supporting}
            </Text>
          ) : null}
        </View>

        <View style={{ gap: 10 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={[type.caption, { color: foreground, opacity: 0.64, fontSize: 9 }]}>
              TRUTH, UNSCRIPTED.
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
              <Text
                style={{
                  fontFamily: "Flexing-Bold",
                  color: foreground,
                  fontSize: 15,
                  lineHeight: 16,
                }}
              >
                SpeakUp
              </Text>
              <Image
                alt=""
                source={require("@/assets/brand/hand-lantern-mark.png")}
                contentFit="contain"
                style={{ width: 20, height: 22, tintColor: foreground }}
              />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function ProfileHeader({ post, foreground }: { post: CommunityPost; foreground: string }) {
  return (
    <View
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <Text selectable style={{ color: foreground, fontSize: 14, fontWeight: "600" }}>
          {post.author}
        </Text>
        <Text style={[type.caption, { color: foreground, opacity: 0.68, fontSize: 10 }]}>
          {post.anonymous ? "Identity protected" : "Community member"}
        </Text>
      </View>
    </View>
  );
}

function DecorativeRings({ color }: { color: string }) {
  return (
    <>
      <View
        style={{
          position: "absolute",
          width: 180,
          height: 180,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: color,
          opacity: 0.1,
          right: -40,
          top: -52,
        }}
      />
      <View
        style={{
          position: "absolute",
          width: 116,
          height: 116,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: color,
          opacity: 0.12,
          right: -8,
          top: -20,
        }}
      />
    </>
  );
}
