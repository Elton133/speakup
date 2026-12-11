import { View, type TextInputProps } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { AppTextInput } from "@/components/app-text-input";
import { useSocial } from "@/theme/social";
import { pin } from "@/theme/pin";

/**
 * A labelled field with its error underneath.
 *
 * The label is a real label, not a placeholder: placeholder-as-label disappears
 * the moment someone starts typing, which is exactly when they need it.
 */
export function AuthField({
  label,
  error,
  hint,
  ...props
}: TextInputProps & { label: string; error?: string; hint?: string }) {
  const s = useSocial();
  return (
    <View style={{ gap: 7 }}>
      <Text style={{ color: pin.text, fontSize: 13, fontWeight: "500", marginLeft: 6 }}>{label}</Text>
      <View
        style={{
          minHeight: 50,
          paddingHorizontal: 16,
          justifyContent: "center",
          borderRadius: 16,
          borderCurve: "continuous",
          borderWidth: 1.5,
          borderColor: error ? s.like : pin.hairline,
        }}
      >
        <AppTextInput
          accessibilityLabel={label}
          placeholderTextColor={pin.muted}
          keyboardAppearance="dark"
          selectionColor="#EC5800"
          style={{ fontSize: 16, paddingVertical: 13, color: pin.text }}
          {...props}
        />
      </View>
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: s.like, fontSize: 12, fontWeight: "600", marginLeft: 6 }}
        >
          {error}
        </Text>
      ) : hint ? (
        <Text style={{ color: pin.muted, fontSize: 12, marginLeft: 6 }}>{hint}</Text>
      ) : null}
    </View>
  );
}
