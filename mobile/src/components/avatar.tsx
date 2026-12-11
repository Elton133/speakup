import { AnonymousIcon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { initialsOf } from "@/lib/format";
import { isDarkColor, socialRadius, useSocial } from "@/theme/social";
import type { ApiAuthor } from "@/api/types";

/**
 * An author's avatar, or the anonymous mark when there is no author.
 *
 * `author` is nullable because the API genuinely sends `null` for an anonymous
 * post — there is no identity to fall back to. Rendering that case here, rather
 * than letting each screen invent a placeholder, is what keeps an anonymous
 * post from accidentally picking up a real person's initials or colour.
 */
export function Avatar({
  author,
  size = 44,
}: {
  author: ApiAuthor | null;
  size?: number;
}) {
  const s = useSocial();

  const base = {
    width: size,
    height: size,
    borderRadius: socialRadius.pill,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderWidth: 1.2,
    borderColor: s.black,
    overflow: "hidden" as const,
  };

  if (!author) {
    return (
      <View style={{ ...base, backgroundColor: s.lavender }}>
        <Icon icon={AnonymousIcon} size={size * 0.52} color={s.onAccent} />
      </View>
    );
  }

  if (author.avatarUrl) {
    return (
      <View style={{ ...base, backgroundColor: author.avatarColor }}>
        <Image
          alt={`${author.displayName}'s profile picture`}
          source={{ uri: author.avatarUrl }}
          contentFit="cover"
          transition={120}
          style={{ width: size, height: size }}
        />
      </View>
    );
  }

  return (
    <View style={{ ...base, backgroundColor: author.avatarColor }}>
      <Text
        // The initials scale with the circle, but the circle is already sized
        // in points — letting the OS text setting grow them too overflows it.
        maxFontSizeMultiplier={1}
        style={{
          color: isDarkColor(author.avatarColor) ? s.white : s.onAccent,
          fontSize: size * 0.3,
          fontWeight: "800",
        }}
      >
        {initialsOf(author.displayName)}
      </Text>
    </View>
  );
}

/** The name and handle line, with the anonymous case handled the same way. */
export function authorName(author: ApiAuthor | null) {
  return author?.displayName ?? "Anonymous";
}

export function authorHandle(author: ApiAuthor | null) {
  return author ? `@${author.handle}` : "identity hidden";
}
