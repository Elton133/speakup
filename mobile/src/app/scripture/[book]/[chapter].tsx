import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinHeader } from "@/components/pin-ui";
import { getChapter, getChapterCount, isScriptureReady, warmScripture } from "@/lib/bible";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

export default function ScriptureChapterScreen() {
  const insets = useSafeAreaInsets();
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
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader title="Scripture" />
        <View style={styles.loading}>
          <ActivityIndicator color={pin.muted} />
          <Text style={styles.caption}>
            Opening {bookName} {chapter}…
          </Text>
        </View>
      </View>
    );

  const atFirst = chapterNumber <= 1;
  const atLast = chapterNumber >= chapterCount;

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Scripture" />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 40,
        }}
      >
        <View style={styles.heading}>
          <Text accessibilityRole="header" selectable style={styles.title}>
            {bookName} {chapterNumber}
          </Text>
          <Text style={styles.caption}>King James Version · {verses.length} verses</Text>
        </View>

        <View style={{ gap: 6 }}>
          {verses.map((v) => {
            const on = v.verse === highlightVerse;
            return (
              <View
                key={v.verse}
                onLayout={(event) => {
                  verseOffsets.current[v.verse] = event.nativeEvent.layout.y;
                }}
                style={[styles.verse, on && styles.verseOn]}
              >
                <Text selectable maxFontSizeMultiplier={0} style={styles.verseText}>
                  <Text style={[styles.verseNumber, on && { color: ORANGE }]}>{v.verse} </Text>
                  {v.text}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.nav}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous chapter"
            accessibilityState={{ disabled: atFirst }}
            disabled={atFirst}
            onPress={() => goToChapter(chapterNumber - 1)}
            style={({ pressed }) => [
              styles.navButton,
              { backgroundColor: pin.fill, opacity: atFirst ? 0.36 : pressed ? 0.75 : 1 },
            ]}
          >
            <Icon icon={ArrowLeft01Icon} size={18} color={pin.text} strokeWidth={2} />
            <Text style={styles.navLabel}>Previous</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next chapter"
            accessibilityState={{ disabled: atLast }}
            disabled={atLast}
            onPress={() => goToChapter(chapterNumber + 1)}
            style={({ pressed }) => [
              styles.navButton,
              { backgroundColor: ORANGE, opacity: atLast ? 0.36 : pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={styles.navLabel}>Next</Text>
            <Icon icon={ArrowRight01Icon} size={18} color={pin.text} strokeWidth={2} />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  caption: { color: pin.muted, fontSize: 13 },
  heading: { paddingTop: 12, paddingBottom: 24, gap: 6 },
  title: { color: pin.text, fontSize: 28, lineHeight: 34, fontWeight: "600", letterSpacing: -0.3 },
  // Constant padding, offset by negative margin, so a highlighted verse does
  // not shift the text around it.
  verse: {
    marginHorizontal: -10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderCurve: "continuous",
  },
  verseOn: { backgroundColor: "rgba(236,88,0,0.16)" },
  verseText: { color: pin.text, fontSize: 17, lineHeight: 26 },
  verseNumber: {
    color: pin.muted,
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  nav: { flexDirection: "row", gap: 10, paddingTop: 32 },
  navButton: {
    flex: 1,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 16,
    borderCurve: "continuous",
  },
  navLabel: { color: pin.text, fontSize: 16, fontWeight: "600" },
});
