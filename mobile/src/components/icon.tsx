import { HugeiconsIcon } from "@hugeicons/react-native";
import type { ComponentProps } from "react";
import { useColors } from "@/theme";

type Props = Omit<ComponentProps<typeof HugeiconsIcon>, "color"> & { color?: string };

export function Icon({ size = 21, color, strokeWidth = 1.7, ...props }: Props) {
  const c = useColors();
  return <HugeiconsIcon size={size} color={color ?? c.ink} strokeWidth={strokeWidth} {...props} />;
}
