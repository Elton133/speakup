import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar, PinHeader, SectionTitle } from "@/components/pin-ui";
import { ErrorState, SkeletonList } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { useBlockedMembers, useSetBlocked } from "@/api/account";
import { pin } from "@/theme/pin";

export default function BlockedMembersScreen() {
  const insets = useSafeAreaInsets();
  const members = useBlockedMembers();
  const setBlocked = useSetBlocked();
  const toast = useToast();
  const blocked = members.data ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="blocked people" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32, flexGrow: 1 }}>
        <Text style={styles.intro}>
          Blocked people cannot see your posts, reply to you, or find you in forums.
        </Text>
        {members.isPending ? (
          <SkeletonList rows={3} />
        ) : members.isError && !members.data ? (
          <ErrorState error={members.error} onRetry={() => void members.refetch()} title="Your blocked list didn't load." />
        ) : blocked.length ? (
          <>
            <SectionTitle>{`${blocked.length} blocked`}</SectionTitle>
            {blocked.map((person) => (
              <View key={person.id} style={styles.row}>
                <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={48} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.name}>
                    {person.displayName}
                  </Text>
                  <Text numberOfLines={1} style={styles.handle}>
                    @{person.handle}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Unblock ${person.displayName}`}
                  hitSlop={8}
                  onPress={() =>
                    Alert.alert(
                      `Unblock ${person.displayName}?`,
                      "They will be able to find and interact with you again.",
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Unblock",
                          onPress: () =>
                            setBlocked.mutate(
                              { userId: person.id, blocked: false },
                              {
                                onError: (e) =>
                                  toast({ title: `Couldn't unblock ${person.displayName}`, detail: errorText(e), tone: "error" }),
                              },
                            ),
                        },
                      ],
                    )
                  }
                  style={({ pressed }) => [styles.unblock, pressed && { opacity: 0.6 }]}
                >
                  <Text style={styles.unblockLabel}>Unblock</Text>
                </Pressable>
              </View>
            ))}
          </>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No one is blocked</Text>
            <Text style={styles.emptyDetail}>Your boundary list is clear.</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { color: pin.muted, fontSize: 15, lineHeight: 21, paddingHorizontal: 16, paddingTop: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  name: { color: pin.text, fontSize: 16, fontWeight: "500" },
  handle: { color: pin.muted, fontSize: 13, marginTop: 2 },
  unblock: {
    height: 36,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  unblockLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 60 },
  emptyTitle: { color: pin.text, fontSize: 17, fontWeight: "600" },
  emptyDetail: { color: pin.muted, fontSize: 15 },
});
