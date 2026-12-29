import { HStack, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, lineLimit, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

export type TodayWidgetProps = {
  prompt: string;
  topic: string;
  /** Consecutive days answered, as of when the app last updated the widget. */
  streak: number;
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
  return (
    <VStack
      alignment="leading"
      spacing={small ? 6 : 8}
      modifiers={[containerBackground("#17120E", "widget"), widgetURL("forooms://today-light")]}
    >
      <Text modifiers={[font({ size: 10, weight: "bold" }), foregroundStyle("#EC5800")]}>TODAY ON FOROOMS</Text>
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
        <Text modifiers={[font({ size: 11, weight: "semibold" }), foregroundStyle("#FFB48A")]}>● {streakLine}</Text>
        {small ? null : <Spacer />}
        {small ? null : (
          <Text modifiers={[font({ size: 11, weight: "medium" }), foregroundStyle("#9A9189"), lineLimit(1)]}>{props.topic}</Text>
        )}
      </HStack>
    </VStack>
  );
};

export default createWidget<TodayWidgetProps>("TodayWidget", TodayWidget);
