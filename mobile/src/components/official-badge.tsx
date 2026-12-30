import { CheckmarkBadge01Icon } from "@hugeicons/core-free-icons";
import { View } from "react-native";
import { Icon } from "@/components/icon";

/** The official @forooms account's badge: an orange seal by its name. */
export function OfficialBadge({ size = 16 }: { size?: number }) {
  return (
    <View accessible accessibilityLabel="Official Forooms account">
      <Icon icon={CheckmarkBadge01Icon} size={size} color="#EC5800" strokeWidth={2} filled />
    </View>
  );
}
