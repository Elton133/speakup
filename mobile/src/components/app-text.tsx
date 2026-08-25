import { Text as NativeText, type TextProps } from "react-native";

export function AppText({ style, ...props }: TextProps) {
  return <NativeText style={[{ fontFamily: "GoogleSansFlex" }, style]} {...props} />;
}
