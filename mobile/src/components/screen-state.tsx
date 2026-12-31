/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import type { ReactNode } from "react";
import { Image, type ImageSource } from "expo-image";
import { View, type ViewStyle } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { PressableScale } from "@/components/pressable-scale";
import { SKELETON_PULSE, SKELETON_PULSE_MS } from "@/theme/motion";
import { useSocial } from "@/theme/social";

/**
 * The loading / empty / error set, in one place.
 *
 * Every list screen needs all three and they are easy to do badly — a bare
 * spinner for loading, nothing at all for empty, and a silent no-op for error.
 * Defining them once also keeps the copy consistent: an empty state explains
 * what will appear here, an error state says what failed and offers a retry.
 */

/** A single pulsing placeholder block. */
export function Skeleton({
  width,
  height = 12,
  radius = 6,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const s = useSocial();
  const reduced = useReducedMotion();
  return (
    <Animated.View
      // Not focusable or announced: a placeholder has nothing to read out.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: s.soft,
          animationName: SKELETON_PULSE,
          // CSS animations ignore the OS Reduce Motion setting, so it is
          // honoured here. 1ms rather than 0 — a zero-length animation is
          // dropped rather than held at its end state — and a single iteration
          // so a loop cannot strobe.
          animationDuration: reduced ? 1 : SKELETON_PULSE_MS,
          animationIterationCount: reduced ? 1 : "infinite",
          animationTimingFunction: "ease-in-out",
        },
        style,
      ]}
    />
  );
}

/** Placeholder shaped like an avatar + two lines of text. */
export function SkeletonRow() {
  return (
    <View style={{ flexDirection: "row", gap: 12, padding: 16 }}>
      <Skeleton width={44} height={44} radius={22} />
      <View style={{ flex: 1, gap: 8, paddingTop: 4 }}>
        <Skeleton width="55%" height={13} />
        <Skeleton width="85%" height={12} />
      </View>
    </View>
  );
}

export function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <View>
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonRow key={i} />
      ))}
    </View>
  );
}

export function EmptyState({
  illustration,
  title,
  detail,
  actionLabel,
  onAction,
}: {
  illustration?: ImageSource;
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const s = useSocial();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        paddingHorizontal: 28,
        paddingVertical: 40,
      }}
    >
      {illustration ? (
        // eslint-disable-next-line jsx-a11y/alt-text
        <Image
          alt=""
          source={illustration}
          contentFit="contain"
          style={{ width: 170, height: 170 }}
        />
      ) : null}
      <Text style={{ color: s.ink, fontSize: 17, fontWeight: "600", textAlign: "center" }}>
        {title}
      </Text>
      {detail ? (
        <Text style={{ color: s.muted, fontSize: 15, lineHeight: 22, textAlign: "center" }}>
          {detail}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <PressableScale
          accessibilityLabel={actionLabel}
          onPress={onAction}
          style={{
            minHeight: 48,
            justifyContent: "center",
            paddingHorizontal: 24,
            borderRadius: 24,
            borderCurve: "continuous",
            backgroundColor: "#EC5800",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 16, lineHeight: 21, fontFamily: "TitanOne" }}>{actionLabel.toLowerCase()}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

export function ErrorState({
  error,
  onRetry,
  title = "That did not load.",
}: {
  error?: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  // Show the real reason when there is one — "Something went wrong" tells the
  // user nothing and hides the cause from bug reports.
  const detail =
    error instanceof Error && error.message
      ? error.message
      : "Check your connection and try again.";
  return (
    <EmptyState
      illustration={require("@/assets/illustrations/offline-light-3d.png")}
      title={title}
      detail={detail}
      actionLabel={onRetry ? "Try again" : undefined}
      onAction={onRetry}
    />
  );
}

/**
 * Picks the right state for a react-query result. Pass as `ListEmptyComponent`:
 * it renders only when the list is empty, which is exactly when one of these
 * three belongs on screen.
 */
export function ListState({
  isLoading,
  error,
  onRetry,
  skeleton,
  empty,
}: {
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** Defaults to generic rows; pass a shape that matches the real content. */
  skeleton?: ReactNode;
  empty: ReactNode;
}) {
  if (isLoading) return <>{skeleton ?? <SkeletonList />}</>;
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  return <>{empty}</>;
}
