import { CustomerSupportIcon, Logout01Icon, Shield01Icon } from "@hugeicons/core-free-icons";
import * as WebBrowser from "expo-web-browser";
import type { ComponentProps } from "react";
import { Alert, Pressable, View } from "react-native";
import { ageGroupProtections } from "@/api/ages";
import { useAuth } from "@/auth/auth-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { DevAgePreview } from "./dev-age-preview";
import { kids } from "./kids-theme";

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://speakup.forum";

function Row({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: ComponentProps<typeof Icon>["icon"];
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingHorizontal: 16,
        borderRadius: 18,
        backgroundColor: kids.card,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon icon={icon} size={22} color={danger ? "#FF8A8A" : kids.text} strokeWidth={1.8} />
      <Text style={{ color: danger ? "#FF8A8A" : kids.text, fontSize: 17, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

/**
 * What a parent sees after the hold-to-confirm gate: what this account can
 * and cannot do, a way to reach us, and signing out. Plain grown-up language,
 * no confetti.
 */
export function GrownUpsPanel() {
  const { user, signOut } = useAuth();
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={{ color: kids.text, fontSize: 26, fontWeight: "700" }}>
          For grown-ups
        </Text>
        <Text style={{ color: kids.muted, fontSize: 16, lineHeight: 23 }}>
          {user ? `${user.displayName} is using SpeakUp Kids.` : "This is SpeakUp Kids."} Here is how this account is
          kept safe.
        </Text>
      </View>
      <View style={{ gap: 8, padding: 16, borderRadius: 20, backgroundColor: "rgba(61,220,151,0.12)" }}>
        {ageGroupProtections.kids.map((p) => (
          <View key={p} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
            <Icon icon={Shield01Icon} size={18} color={kids.good} strokeWidth={2} />
            <Text style={{ flex: 1, color: kids.text, fontSize: 15, lineHeight: 21 }}>{p}</Text>
          </View>
        ))}
      </View>
      <Row
        icon={CustomerSupportIcon}
        label="Contact SpeakUp"
        onPress={() =>
          WebBrowser.openBrowserAsync(`${WEB}/contact`, {
            presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
          }).catch(() => undefined)
        }
      />
      <Row
        icon={Logout01Icon}
        label="Sign out"
        danger
        onPress={() =>
          Alert.alert("Sign out of SpeakUp Kids?", "Stars and badges are kept for next time.", [
            { text: "Cancel", style: "cancel" },
            { text: "Sign out", style: "destructive", onPress: () => signOut() },
          ])
        }
      />
      <DevAgePreview />
    </View>
  );
}
