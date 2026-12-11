import { TextInput, type TextInputProps } from "react-native";
import { useTheme } from "@/theme/theme-preference";
import { useSocial } from "@/theme/social";

/**
 * `TextInput` with the defaults every field in this app wants, so each call
 * site only declares what is actually specific to its field.
 *
 * The one that is easy to miss is `keyboardAppearance`: without it iOS raises a
 * light keyboard under a dark app, which is the most visible "this is not a
 * native app" tell in the whole product. It is iOS-only and ignored elsewhere.
 *
 * Semantic props still belong at the call site — `textContentType`,
 * `autoComplete` and `keyboardType` describe what a field *is*, and getting
 * them right is what turns on password-manager entry, autofill and the correct
 * keyboard layout.
 */
export function AppTextInput({ style, ...props }: TextInputProps) {
  const s = useSocial();
  const { scheme } = useTheme();
  return (
    <TextInput
      keyboardAppearance={scheme === "dark" ? "dark" : "light"}
      placeholderTextColor={s.muted}
      style={[{ fontFamily: "GoogleSansFlex", color: s.ink }, style]}
      {...props}
    />
  );
}
