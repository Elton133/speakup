import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { getChapter, getChapterCount } from "@/lib/bible";
import { palette, radius, spacing, type } from "@/theme";

export default function ScriptureChapterScreen() {
  const { book, chapter, verse } = useLocalSearchParams<{
    book: string;
    chapter: string;
    verse?: string;
  }>();
  const bookName = decodeURIComponent(book);
  const chapterNumber = Number(chapter);
  const highlightVerse = verse ? Number(verse) : null;
  const verses = getChapter(bookName, chapterNumber);
  const chapterCount = getChapterCount(bookName);
  const scrollRef = useRef<ScrollView>(null);
  const verseOffsets = useRef<Record<number, number>>({});

  useEffect(() => {
    if (!highlightVerse) return;
    const y = verseOffsets.current[highlightVerse];
    if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - 100), animated: true });
  }, [highlightVerse, verses.length]);

  function goToChapter(next: number) {
    router.setParams({ chapter: String(next) });
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.paper }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
          paddingHorizontal: spacing.md,
          paddingTop: spacing.xxl,
          paddingBottom: spacing.md,
        }}
      >
        <Pressable
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={{ padding: spacing.xs }}
        >
          <Icon icon={ArrowLeft01Icon} color={palette.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[type.caption, { color: palette.grey, fontWeight: "800", letterSpacing: 1.3 }]}>
            KING JAMES VERSION
          </Text>
          <Text style={[type.title, { color: palette.ink }]}>
            {bookName} {chapterNumber}
          </Text>
        </View>
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xxl,
          gap: spacing.md,
        }}
      >
        {verses.map((v) => (
          <View
            key={v.verse}
            onLayout={(event) => {
              verseOffsets.current[v.verse] = event.nativeEvent.layout.y;
            }}
            style={{
              flexDirection: "row",
              gap: spacing.sm,
              padding: v.verse === highlightVerse ? spacing.sm : 0,
              backgroundColor: v.verse === highlightVerse ? "#FFF3DA" : "transparent",
              borderRadius: radius.md,
              borderCurve: "continuous",
            }}
          >
            <Text
              style={[
                type.caption,
                { color: palette.grey, fontWeight: "800", fontVariant: ["tabular-nums"], width: 22 },
              ]}
            >
              {v.verse}
            </Text>
            <Text selectable style={[type.body, { color: palette.charcoal, flex: 1 }]}>
              {v.text}
            </Text>
          </View>
        ))}
        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: spacing.lg }}>
          <Pressable
            disabled={chapterNumber <= 1}
            onPress={() => goToChapter(chapterNumber - 1)}
            style={{ opacity: chapterNumber <= 1 ? 0.3 : 1 }}
          >
            <Text style={{ color: palette.ink, fontWeight: "800" }}>← Previous chapter</Text>
          </Pressable>
          <Pressable
            disabled={chapterNumber >= chapterCount}
            onPress={() => goToChapter(chapterNumber + 1)}
            style={{ opacity: chapterNumber >= chapterCount ? 0.3 : 1 }}
          >
            <Text style={{ color: palette.ink, fontWeight: "800" }}>Next chapter →</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
