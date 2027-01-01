import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { EmptyState, ErrorState } from "@/components/screen-state";
import { ApiError } from "@/lib/api-client";
import { goBack } from "@/lib/navigation";
import { hint, rowTitle, smallLabel } from "@/theme/type";

/** A deleted conversation, or one the viewer was removed from or blocked in. */
export function isUnavailable(error: unknown) {
  return error instanceof ApiError && (error.status === 403 || error.status === 404);
}

/**
 * What a chat shows when its messages don't load, in place of the "say hi"
 * intro, which would wrongly suggest an empty conversation.
 */
export function ChatLoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (isUnavailable(error)) {
    return (
      <EmptyState
        title="This conversation isn't available"
        detail="It may have been deleted, or you no longer have access to it."
        actionLabel="Go back"
        onAction={() => goBack()}
      />
    );
  }
  return <ErrorState error={error} onRetry={onRetry} title="Messages didn't load." />;
}

/** A small bar for when the chat is one part of a screen (a circle's drawer). */
export function ChatLoadErrorBar({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const unavailable = isUnavailable(error);
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={rowTitle}>{unavailable ? "This chat isn't available" : "Messages didn't load"}</Text>
        <Text style={hint} numberOfLines={2}>
          {unavailable
            ? "You may no longer have access to it."
            : error instanceof Error && error.message
              ? error.message
              : "Check your connection and try again."}
        </Text>
      </View>
      {unavailable ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try again"
          onPress={onRetry}
          style={({ pressed }) => [styles.retry, pressed && { opacity: 0.8 }]}
        >
          <Text style={[smallLabel, { color: "#FFFFFF" }]}>try again</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    margin: 12,
    padding: 16,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: "#121212",
    borderWidth: 1,
    borderColor: "#262626",
  },
  retry: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    justifyContent: "center",
    backgroundColor: "#EC5800",
  },
});
