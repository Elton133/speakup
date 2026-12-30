import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { Add01Icon, ArrowUp02Icon, BubbleChatAddIcon, Clock01Icon, MailAccount01Icon, UserBlock01Icon } from "@hugeicons/core-free-icons";

/**
 * The few chat icons the shared set (../icons.tsx) doesn't have. Same
 * Hugeicons as the phone app, same props as the shared ones.
 */
type P = { size?: number; className?: string; strokeWidth?: number };

function make(icon: IconSvgElement, defaultStroke = 1.8) {
  function Icon({ size = 24, className, strokeWidth = defaultStroke }: P) {
    return <HugeiconsIcon icon={icon} size={size} color="currentColor" strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
  }
  return Icon;
}

/** The send arrow on the message box (the app's ↑). */
export const SendUpIcon = make(ArrowUp02Icon, 2.2);
export const ClockIcon = make(Clock01Icon);
export const RequestsIcon = make(MailAccount01Icon, 1.7);
export const NewChatIcon = make(BubbleChatAddIcon);
export const AddIcon = make(Add01Icon, 2);
export const BlockIcon = make(UserBlock01Icon);
