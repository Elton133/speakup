import { HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import { aspectRatio, containerBackground, font, foregroundStyle, frame, lineLimit, padding, resizable, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

export type TodayWidgetProps = {
  prompt: string;
  topic: string;
  /** Consecutive days answered, as of when the app last updated the widget. */
  streak: number;
  /** The Forooms gradient, copied into the app group by sync-today.ts. */
  background?: string | null;
};

/**
 * "Today on forooms" on the home screen: the day's question and your streak.
 * Tapping it opens Today on forooms. The app hands it a fortnight of
 * questions in advance (see sync-today.ts), so it turns over at midnight
 * without the app being opened.
 *
 * Widget code runs in its own tiny runtime: no hooks, no state, no constants
 * from outside this function, only literal values.
 */
const TodayWidget = (props: TodayWidgetProps, environment: WidgetEnvironment) => {
  "widget";
  const small = environment.widgetFamily === "systemSmall";
  const streakLine =
    props.streak > 1 ? `${props.streak}-day streak` : props.streak === 1 ? "Day one" : "Start a streak";
  const content = (
    <VStack alignment="leading" spacing={small ? 6 : 8} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: "topLeading" }), padding({ all: 16 })]}>
      <Text modifiers={[font({ size: 10, weight: "bold" }), foregroundStyle("#FFFFFF")]}>TODAY ON FOROOMS</Text>
      <Text
        modifiers={[
          font({ size: small ? 15 : 17, weight: "semibold", design: "serif" }),
          foregroundStyle("#FFFFFF"),
          lineLimit(small ? 4 : 3),
        ]}
      >
        {props.prompt}
      </Text>
      <Spacer />
      <HStack spacing={6}>
        <Text modifiers={[font({ size: 11, weight: "bold" }), foregroundStyle("#FFFFFF")]}>● {streakLine}</Text>
        {small ? null : <Spacer />}
        {small ? null : (
          <Text modifiers={[font({ size: 11, weight: "semibold" }), foregroundStyle("#FFFFFF"), lineLimit(1)]}>{props.topic}</Text>
        )}
      </HStack>
    </VStack>
  );
  // The Forooms gradient behind the words, with a dark wash so they read.
  return (
    <ZStack modifiers={[containerBackground("#0B0B0B", "widget"), widgetURL("forooms://today-light")]}>
      {props.background ? (
        // A decorative SwiftUI image: no alt text in a widget.
        // eslint-disable-next-line jsx-a11y/alt-text
        <Image uiImage={props.background} modifiers={[resizable(), aspectRatio({ contentMode: "fill" }), frame({ maxWidth: 10000, maxHeight: 10000 })]} />
      ) : null}
      <Rectangle modifiers={[foregroundStyle("rgba(0,0,0,0.42)")]} />
      {content}
    </ZStack>
  );
};

export default createWidget<TodayWidgetProps>("TodayWidget", TodayWidget);
