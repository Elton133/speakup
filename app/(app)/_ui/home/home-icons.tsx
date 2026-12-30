import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { CheckmarkCircle02Icon, Fire02Icon, Refresh01Icon } from "@hugeicons/core-free-icons";

/** Icons only Home's daily things use (the shared set lives in ../icons.tsx). */
type P = { size?: number; strokeWidth?: number };

function make(icon: IconSvgElement) {
  function Icon({ size = 20, strokeWidth = 1.8 }: P) {
    return <HugeiconsIcon icon={icon} size={size} color="currentColor" strokeWidth={strokeWidth} aria-hidden="true" />;
  }
  return Icon;
}

export const FireIcon = make(Fire02Icon);
export const RefreshIcon = make(Refresh01Icon);
export const DoneIcon = make(CheckmarkCircle02Icon);
