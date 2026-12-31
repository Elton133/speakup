import { router, useLocalSearchParams, type Href } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PinHeader } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { useCircleInvitePreview, useJoinCircle } from "@/api/social";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** A circle invite link (forooms.co/c/<code>): see the circle, then join. */
export default function CircleInviteScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const preview = useCircleInvitePreview(code);
  const join = useJoinCircle(code ?? "");
  const c = preview.data?.circle;

  function open(id: string, name: string) {
    router.replace({ pathname: "/circles/[id]", params: { id, name } } as unknown as Href);
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader />
      <View style={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        {preview.isPending ? (
          <ActivityIndicator color={pin.muted} />
        ) : !c ? (
          <>
            <Text style={styles.title}>This invite doesn&apos;t work</Text>
            <Text style={styles.detail}>{preview.error ? errorText(preview.error) : "Ask for a new link."}</Text>
          </>
        ) : (
          <>
            <View style={[styles.badge, { backgroundColor: c.color }]}>
              <Text style={styles.badgeText}>{c.name.trim().charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={styles.kicker}>you&apos;re invited to the circle</Text>
            <Text style={styles.title}>{c.name}</Text>
            {c.description ? <Text style={styles.detail}>{c.description}</Text> : null}
            <Text style={styles.meta}>
              {c.visibility === "public" ? "public" : "private"} · {c.memberCount} {c.memberCount === 1 ? "member" : "members"}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={join.isPending}
              onPress={() =>
                preview.data?.member
                  ? open(c.id, c.name)
                  : join.mutate(undefined, {
                      onSuccess: ({ circle }) => open(circle.id, circle.name),
                      onError: (e) => toast({ title: "Couldn't join", detail: errorText(e), tone: "error" }),
                    })
              }
              style={({ pressed }) => [styles.join, pressed && { opacity: 0.85 }]}
            >
              {join.isPending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.joinText}>{preview.data?.member ? "open circle" : "join circle"}</Text>
              )}
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 10 },
  badge: { width: 96, height: 96, borderRadius: 32, borderCurve: "continuous", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  badgeText: { color: "#FFFFFF", fontSize: 40, fontWeight: "800" },
  kicker: { color: pin.muted, fontSize: 15 },
  title: { color: pin.text, fontSize: 26, fontWeight: "800", textAlign: "center" },
  detail: { color: "#D8D8D2", fontSize: 15, lineHeight: 21, textAlign: "center" },
  meta: { color: pin.muted, fontSize: 14 },
  join: { alignSelf: "stretch", height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE, marginTop: 18 },
  joinText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
});
