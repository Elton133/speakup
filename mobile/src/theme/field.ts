import type { TextStyle, ViewStyle } from "react-native";

/**
 * The one in-app input look, taken from the search bar on Discover: 50pt
 * tall, 18pt corners, a #121212 fill, no border, 17pt text. Sign-in and
 * sign-up keep their own fields; everything else uses these.
 */
export const FIELD_FILL = "#121212";

/** A plain TextInput styled as the field. */
export const field: TextStyle = {
  minHeight: 50,
  paddingHorizontal: 16,
  paddingVertical: 13,
  borderRadius: 18,
  borderCurve: "continuous",
  backgroundColor: FIELD_FILL,
  color: "#FFFFFF",
  fontSize: 17,
  fontFamily: "GoogleSansFlex",
};

/** The same field as a row, for an icon or prefix next to a `fieldInput`. */
export const fieldBox: ViewStyle = {
  minHeight: 50,
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  paddingHorizontal: 16,
  borderRadius: 18,
  borderCurve: "continuous",
  backgroundColor: FIELD_FILL,
};

/** The TextInput inside a `fieldBox`. */
export const fieldInput: TextStyle = { flex: 1, padding: 0, color: "#FFFFFF", fontSize: 17, fontFamily: "GoogleSansFlex" };

/** Added to `field` for several lines. */
export const fieldMultiline: TextStyle = { minHeight: 110, paddingTop: 14, textAlignVertical: "top" };
