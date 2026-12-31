import type { TextStyle } from "react-native";
import { pin } from "@/theme/pin";

/**
 * The type scale for sheets and buttons, so every "host a room", "start a
 * circle" or "go live" sheet reads the same. Titan One is for titles and
 * button labels; Google Sans Flex is for everything you read.
 *
 *   sheet title     Titan One 18
 *   button label    Titan One 16
 *   small label     Titan One 14 (chips, tabs, section labels)
 *   row title       Google Sans 16, semibold
 *   row detail      Google Sans 13
 *   hint            Google Sans 13
 */
export const TITAN = "TitanOne";

export const sheetTitle: TextStyle = { fontFamily: TITAN, fontSize: 18, lineHeight: 23, color: pin.text };

/** The label on a full-width pill button. Set `color` for light buttons. */
export const buttonLabel: TextStyle = { fontFamily: TITAN, fontSize: 16, lineHeight: 21, color: "#FFFFFF" };

/** A chip, tab or section label. */
export const smallLabel: TextStyle = { fontFamily: TITAN, fontSize: 14, lineHeight: 18, color: pin.text };

export const rowTitle: TextStyle = { fontSize: 16, lineHeight: 21, fontWeight: "600", color: pin.text };
export const rowDetail: TextStyle = { fontSize: 13, lineHeight: 18, color: pin.muted };
export const hint: TextStyle = { fontSize: 13, lineHeight: 18, color: pin.muted };

/** Full-width pill button height, everywhere. */
export const BUTTON_HEIGHT = 48;
