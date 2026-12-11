import { Bookmark02Icon, FilterIcon, GridViewIcon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinGrid } from "@/components/pin-grid";
import { Chip, PinHeader } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { useSavedPosts } from "@/api/posts";
import { pin } from "@/theme/pin";

/**
 * Filters, not collections. The mock had "Ideas" and "Read later" as though
 * saves could be filed into named groups; nothing on the server stores that, so
 * what is left is what can actually be derived from a saved post.
 */
const filters = ["Scripture", "Prayers", "Questions"] as const;
type Filter = "All" | (typeof filters)[number];

export default function SavedScreen() {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>("All");
  const saved = useSavedPosts();
  // A new filter replays the cards' staggered entrance.
  const replaying = useReplay(filter);

  const all = saved.data ?? [];
  const visible = all.filter((post) =>
    filter === "All"
      ? true
      : filter === "Scripture"
        ? Boolean(post.scripture)
        : filter === "Prayers"
          ? post.kind === "prayer"
          : post.kind === "question",
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinGrid
        columns={3}
        posts={replaying ? NO_POSTS : visible}
        bottomInset={insets.bottom + 32}
        refreshing={saved.isRefetching}
        onRefresh={saved.refetch}
        header={
          <View>
            <PinHeader title="Saved" />
            <Text style={styles.lede}>Save posts and return when you have more time.</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              <SpringChip
                icon={GridViewIcon}
                active={filter === "All"}
                onPress={() => setFilter("All")}
              />
              {filters.map((item) => (
                <SpringChip
                  key={item}
                  label={item}
                  active={filter === item}
                  onPress={() => setFilter(filter === item ? "All" : item)}
                />
              ))}
            </ScrollView>
          </View>
        }
        empty={
          <ListState
            isLoading={saved.isPending}
            error={saved.error}
            onRetry={saved.refetch}
            empty={
              // Nothing saved at all and nothing matching this filter are
              // different problems, and the second one is fixed by switching
              // filters rather than by going and saving something.
              replaying ? (
                <View style={{ height: 240 }} />
              ) : all.length === 0 ? (
                <View style={{ flex: 1 }}>
                  <FloatingIcon icon={Bookmark02Icon} />
                  <EmptyState
                    title="Nothing saved yet"
                    detail="Tap ••• on any post and choose Save to keep it here."
                  />
                </View>
              ) : (
                <View style={{ flex: 1 }}>
                  <FloatingIcon icon={FilterIcon} />
                  <EmptyState
                    title={`Nothing under ${filter}`}
                    detail="Try another filter."
                    actionLabel="Show all"
                    onAction={() => setFilter("All")}
                  />
                </View>
              )
            }
          />
        }
      />
    </View>
  );
}

const NO_POSTS: never[] = [];

/**
 * True for one frame after `key` changes. Emptying the grid for that frame
 * remounts its cards, so their staggered entrance plays again for the new
 * list while the header stays put.
 */
function useReplay(key: string) {
  const reduced = useReducedMotion();
  const [seen, setSeen] = useState(key);
  const [hold, setHold] = useState(false);
  if (seen !== key) {
    setSeen(key);
    if (!reduced) setHold(true);
  }
  useEffect(() => {
    if (!hold) return;
    const frame = requestAnimationFrame(() => setHold(false));
    return () => cancelAnimationFrame(frame);
  }, [hold]);
  return hold;
}

/** A filter chip that springs when it becomes the selected one. */
function SpringChip(props: ComponentProps<typeof Chip>) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const was = useRef(props.active);
  useEffect(() => {
    if (props.active && !was.current && !reduced) {
      scale.set(
        withSequence(
          withTiming(0.88, { duration: 80 }),
          withSpring(1, { damping: 8, stiffness: 320, mass: 0.6 }),
        ),
      );
    }
    was.current = props.active;
  }, [props.active, reduced, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={style}>
      <Chip {...props} />
    </Animated.View>
  );
}

/** The empty state's icon, drifting gently up and down. */
function FloatingIcon({ icon }: { icon: ComponentProps<typeof Icon>["icon"] }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    y.set(
      withRepeat(
        withSequence(withTiming(-7, { duration: 1400 }), withTiming(0, { duration: 1400 })),
        -1,
      ),
    );
  }, [reduced, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View style={[styles.floating, style]}>
      <Icon icon={icon} size={30} color={pin.text} strokeWidth={1.5} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floating: {
    alignSelf: "center",
    width: 68,
    height: 68,
    marginTop: 28,
    marginBottom: -24,
    borderRadius: 24,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  lede: { color: pin.muted, fontSize: 15, lineHeight: 21, paddingHorizontal: 16 },
  chips: { gap: 6, paddingHorizontal: 8, paddingTop: 14, paddingBottom: 12 },
});
