import { HugeiconsIcon } from "@hugeicons/react-native";
import type { ComponentProps } from "react";
import { useSocial } from "@/theme/social";

type Props = Omit<ComponentProps<typeof HugeiconsIcon>, "color"> & {
  color?: string;
  /**
   * Fills the glyph's interior instead of leaving it hollow — the "active"
   * state for a toggle like like/save.
   *
   * The free Hugeicons set is stroke-only: every path carries
   * `stroke: "currentColor"` and no `fill`, and the renderer puts
   * `fill: "none"` on the root `<Svg>`. Passing `fill` here overrides that
   * root attribute, and because the paths declare no fill of their own they
   * inherit it. Defaults to the stroke colour so the shape reads as one solid
   * mark rather than an outline around a differently-coloured centre.
   */
  filled?: boolean;
};

export function Icon({ size = 21, color, strokeWidth = 1.7, filled, ...props }: Props) {
  const s = useSocial();
  const resolved = color ?? s.ink;
  return (
    <HugeiconsIcon
      size={size}
      color={resolved}
      strokeWidth={strokeWidth}
      {...(filled ? { fill: resolved } : null)}
      {...props}
    />
  );
}
