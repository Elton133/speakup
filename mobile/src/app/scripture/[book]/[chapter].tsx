import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { getChapter, getChapterCount, isScriptureReady, warmScripture } from "@/lib/bible";
import { radius, spacing, type, useColors } from "@/theme";

export default function ScriptureChapterScreen() {
  const c = useColors();
  const { book, chapter, verse } = useLocalSearchParams<{
    book: string;
    chapter: string;
    verse?: string;
  }>();
  const bookName = decodeURIComponent(book);
  const chapterNumber = Number(chapter);
  const highlightVerse = verse ? Number(verse) : null;

  // The KJV parse blocks the JS thread, so wait a frame and show a spinner
  // rather than freezing on the chapter the reader just tapped.
  const [ready, setReady] = useState(isScriptureReady);
  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    warmScripture().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [ready]);

  const verses = ready ? getChapter(bookName, chapterNumber) : [];
  const chapterCount = ready ? getChapterCount(bookName) : 0;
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

  if (!ready)
    return (
      <ScreenBackground style={{ alignItems: "center", justifyContent: "center", gap: spacing.md }}>
        <ActivityIndicator color={c.ink} />
        <Text style={[type.caption, { color: c.grey }]}>
          Opening {bookName} {chapter}…
        </Text>
      </ScreenBackground>
    );

  return (
    <ScreenBackground>
      <ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          paddingBottom: spacing.xxl,
          gap: spacing.lg,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={({ pressed }) => ({
              width: 40,
              height: 40,
              borderRadius: radius.full,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? c.line : c.white,
              borderWidth: 1,
              borderColor: c.line,
            })}
          >
            <Icon icon={ArrowLeft01Icon} size={18} color={c.ink} />
          </Pressable>
          <View>
            <Text style={{ color: c.ink, fontSize: 16, fontWeight: "600" }}>Scripture</Text>
            <Text style={[type.caption, { color: c.grey }]}>King James Version</Text>
          </View>
        </View>
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.sm,
            borderRadius: radius.lg,
            borderCurve: "continuous",
            backgroundColor: c.fill,
          }}
        >
          <Text
            style={[type.caption, { color: c.emberSoft, fontWeight: "700", letterSpacing: 1.2 }]}
          >
            KING JAMES VERSION
          </Text>
          <Text
            selectable
            style={{ fontFamily: "Flexing", color: c.onFill, fontSize: 36, lineHeight: 40 }}
          >
            {bookName} {chapterNumber}
          </Text>
          <Text style={[type.caption, { color: c.onFill, opacity: 0.62 }]}>
            {verses.length} verses
          </Text>
        </View>
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.lg,
            borderRadius: radius.lg,
            borderCurve: "continuous",
            backgroundColor: c.white,
            borderWidth: 1,
            borderColor: c.line,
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
                backgroundColor: v.verse === highlightVerse ? c.highlight : "transparent",
                borderRadius: radius.md,
                borderCurve: "continuous",
              }}
            >
              <Text
                style={[
                  type.caption,
                  {
                    color: c.grey,
                    fontWeight: "800",
                    fontVariant: ["tabular-nums"],
                    width: 22,
                  },
                ]}
              >
                {v.verse}
              </Text>
              <Text selectable style={[type.body, { color: c.charcoal, flex: 1 }]}>
                {v.text}
              </Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous chapter"
            disabled={chapterNumber <= 1}
            onPress={() => goToChapter(chapterNumber - 1)}
            style={({ pressed }) => ({
              minHeight: 40,
              paddingHorizontal: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              borderRadius: radius.full,
              borderCurve: "continuous",
              backgroundColor: pressed ? c.line : c.white,
              borderWidth: 1,
              borderColor: c.line,
              opacity: chapterNumber <= 1 ? 0.36 : 1,
            })}
          >
            <Icon icon={ArrowLeft01Icon} size={17} color={c.ink} />
            <Text style={{ color: c.ink, fontSize: 13, fontWeight: "600" }}>Previous</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next chapter"
            disabled={chapterNumber >= chapterCount}
            onPress={() => goToChapter(chapterNumber + 1)}
            style={({ pressed }) => ({
              minHeight: 40,
              paddingHorizontal: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              borderRadius: radius.full,
              borderCurve: "continuous",
              backgroundColor: c.fill,
              opacity: chapterNumber >= chapterCount ? 0.36 : pressed ? 0.72 : 1,
            })}
          >
            <Text style={{ color: c.onFill, fontSize: 13, fontWeight: "600" }}>Next</Text>
            <Icon icon={ArrowRight01Icon} size={17} color={c.onFill} />
          </Pressable>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}
