import type { PropsWithChildren, ReactNode } from "react";
import { ScrollView, View, type ScrollViewProps, type StyleProp, type ViewStyle } from "react-native";
import { PageHeader } from "@/components/social-ui";
import { useSocial } from "@/theme/social";

/**
 * A screen with a back header, wired so the safe-area rules cannot be broken.
 *
 * Three separate bugs came from composing those rules by hand — a form sheet
 * that rendered completely blank, twenty-one screens with a doubled top inset,
 * and headers pushed in from the left with a short divider. Each time the
 * mistake was the same shape: two things both claiming the top inset, or a
 * header nested inside padding that was not meant for it.
 *
 * This component makes all three impossible rather than documented:
 *
 * 1. **One owner of the top inset.** `PageHeader` adds `insets.top`; the root
 *    here is a plain `View`, never `ScreenView`, so nothing adds it twice.
 * 2. **`contentInsetAdjustmentBehavior="never"`.** iOS defaults it to
 *    `"automatic"`, which measures against the window and double-pads under a
 *    header that already handled it. Omitting the prop is NOT the same as
 *    disabling it, which is exactly why this keeps recurring.
 * 3. **The header sits outside the scroll container.** Nested inside a padded
 *    `contentContainerStyle` it inherits that padding on top of its own, so it
 *    drifts from the gutter and its divider stops short of both edges.
 *
 * For a `FlatList` screen, leave `scroll` off, render the list as the child and
 * spread {@link screenScrollProps} onto it — the header stays outside it here.
 */

/** The scroll props any list on a headered screen must carry. See rule 2. */
export const screenScrollProps = {
  contentInsetAdjustmentBehavior: "never",
} as const satisfies Partial<ScrollViewProps>;

type Props = PropsWithChildren<{
  title: string;
  eyebrow?: string;
  /** Label for the header's trailing button. */
  action?: string;
  onAction?: () => void;
  /** Wraps children in a correctly configured ScrollView. */
  scroll?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Rendered between the header and the content, outside any scrolling. */
  below?: ReactNode;
}>;

export function ScreenScaffold({
  title,
  eyebrow,
  action,
  onAction,
  scroll,
  contentContainerStyle,
  below,
  children,
}: Props) {
  const s = useSocial();
  return (
    <View style={{ flex: 1, backgroundColor: s.surface }}>
      <PageHeader title={title} eyebrow={eyebrow} action={action} onAction={onAction} />
      {below}
      {scroll ? (
        <ScrollView
          {...screenScrollProps}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={contentContainerStyle}
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
}
