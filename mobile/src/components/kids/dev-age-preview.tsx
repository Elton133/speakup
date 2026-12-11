import { useState } from "react";
import { Pressable, View } from "react-native";
import { DEV_AGE_PREVIEW, setDevAgePreview, type AgePreview } from "@/api/ages";
import { useAuth } from "@/auth/auth-context";
import { AppText as Text } from "@/components/app-text";

const OPTIONS: { id: AgePreview; label: string }[] = [
  { id: "kids", label: "Kids" },
  { id: "kids_waiting", label: "Kids (awaiting grown-up)" },
  { id: "teens", label: "Teens" },
  { id: "young_adults", label: "Young adults" },
  { id: "adults", label: "Adults" },
];

/**
 * DEV ONLY. Switches the demo account between spaces so each one can be tried
 * on a single device. Renders nothing unless `__DEV__` and the dev bypass are
 * both on, so it can never reach a release build or a real account.
 */
export function DevAgePreview() {
  const { user, refreshUser } = useAuth();
  const [busy, setBusy] = useState<AgePreview | null>(null);
  if (!DEV_AGE_PREVIEW) return null;

  const current: AgePreview | undefined =
    user?.ageGroup === "kids" && user.parentApproved === false ? "kids_waiting" : user?.ageGroup;

  async function pick(id: AgePreview) {
    if (busy) return;
    setBusy(id);
    try {
      await setDevAgePreview(id);
      // Routing follows the user: refreshing flips the navigator's guards.
      await refreshUser();
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: 10, paddingHorizontal: 16 }}>
      <Text style={{ color: "#A5A5A0", fontSize: 13, lineHeight: 18 }}>
        Developer preview: switch the demo account into each space. Only visible with the dev bypass on.
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {OPTIONS.map((o) => {
          const on = current === o.id;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, busy: busy === o.id }}
              accessibilityLabel={`Preview as ${o.label}`}
              onPress={() => pick(o.id)}
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 14,
                justifyContent: "center",
                borderRadius: 14,
                backgroundColor: on ? "#EC5800" : "rgba(255,255,255,0.1)",
                opacity: pressed || busy === o.id ? 0.6 : 1,
              })}
            >
              <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "600" }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
