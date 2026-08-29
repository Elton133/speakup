import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { loadOutreachEvents, requestOutreachPlace, withdrawOutreachRequest } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { ScreenBackground } from "@/components/screen-background";
import { radius, spacing, type, useColors } from "@/theme";

export default function OutreachDetailScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const events = useQuery({ queryKey: ["outreach-events"], queryFn: loadOutreachEvents });
  const event = events.data?.find((item) => item.id === id);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const join = useMutation({
    mutationFn: () =>
      requestOutreachPlace({
        eventId: id,
        emergencyContactName: contactName,
        emergencyContactPhone: contactPhone,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["outreach-events"] });
      Alert.alert("Request received", "The outreach team will confirm the place privately.");
    },
    onError: (error) =>
      Alert.alert(
        "Could not request a place",
        error instanceof Error ? error.message : "Please try again.",
      ),
  });
  const withdraw = useMutation({
    mutationFn: () => withdrawOutreachRequest(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["outreach-events"] }),
  });
  if (!event)
    return (
      <ScreenBackground>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl }}
        >
          <Text selectable style={[type.body, { color: c.grey }]}>
            {events.isLoading ? "Loading outreach…" : "This outreach is not available."}
          </Text>
        </View>
      </ScreenBackground>
    );
  const hasRequest = Boolean(event.volunteerStatus);
  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 90, gap: spacing.xl }}
      >
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: c.ink, fontWeight: "800" }}>Back</Text>
        </Pressable>
        <View style={{ gap: spacing.sm }}>
          <Text style={[type.caption, { color: c.signal, fontWeight: "800", letterSpacing: 1.2 }]}>
            {event.status.toUpperCase()}
          </Text>
          <Text selectable style={[type.display, { color: c.ink }]}>
            {event.title}
          </Text>
          <Text selectable style={[type.body, { color: c.grey }]}>
            {event.summary}
          </Text>
        </View>
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.sm,
            borderRadius: radius.lg,
            backgroundColor: c.cardWarm,
            borderWidth: 1,
            borderColor: c.line,
          }}
        >
          <Text style={{ color: c.ink, fontWeight: "800" }}>{event.partnerName}</Text>
          <Text selectable style={[type.body, { color: c.charcoal }]}>
            {event.publicLocation}
          </Text>
          <Text selectable style={[type.caption, { color: c.grey }]}>
            {event.safeguardingNote}
          </Text>
        </View>
        {event.needs.length ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: c.ink, fontSize: 19, fontWeight: "800" }}>
              What the partner requested
            </Text>
            {event.needs.map((need) => (
              <View key={need} style={{ flexDirection: "row", gap: spacing.sm }}>
                <Text style={{ color: c.signal }}>•</Text>
                <Text selectable style={[type.body, { flex: 1, color: c.charcoal }]}>
                  {need}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {hasRequest ? (
          <View style={{ gap: spacing.md }}>
            <Text selectable style={[type.body, { color: c.ink }]}>
              Your volunteer status:{" "}
              <Text style={{ fontWeight: "800" }}>{event.volunteerStatus}</Text>
            </Text>
            {["requested", "waitlisted"].includes(event.volunteerStatus || "") ? (
              <Pressable
                disabled={withdraw.isPending}
                onPress={() => withdraw.mutate()}
                style={{
                  minHeight: 52,
                  borderRadius: radius.full,
                  borderWidth: 1,
                  borderColor: c.line,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: c.ink, fontWeight: "800" }}>Withdraw request</Text>
              </Pressable>
            ) : null}
          </View>
        ) : event.status === "confirmed" ? (
          <View style={{ gap: spacing.md }}>
            <Text style={{ color: c.ink, fontSize: 19, fontWeight: "800" }}>
              Request a volunteer place
            </Text>
            <TextInput
              value={contactName}
              onChangeText={setContactName}
              placeholder="Emergency contact name"
              placeholderTextColor={c.grey}
              style={{
                minHeight: 52,
                paddingHorizontal: spacing.md,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.line,
                backgroundColor: c.white,
                color: c.ink,
                fontFamily: "GoogleSansFlex",
              }}
            />
            <TextInput
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
              placeholder="Emergency contact phone"
              placeholderTextColor={c.grey}
              style={{
                minHeight: 52,
                paddingHorizontal: spacing.md,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.line,
                backgroundColor: c.white,
                color: c.ink,
                fontFamily: "GoogleSansFlex",
              }}
            />
            <Text selectable style={[type.caption, { color: c.grey }]}>
              By requesting a place, you agree to the safeguarding code. Your emergency contact is
              visible only to authorized outreach leaders.
            </Text>
            <Pressable
              disabled={
                join.isPending || contactName.trim().length < 2 || contactPhone.trim().length < 5
              }
              onPress={() => join.mutate()}
              style={({ pressed }) => ({
                minHeight: 54,
                borderRadius: radius.full,
                backgroundColor: c.fill,
                alignItems: "center",
                justifyContent: "center",
                opacity:
                  pressed ||
                  join.isPending ||
                  contactName.trim().length < 2 ||
                  contactPhone.trim().length < 5
                    ? 0.5
                    : 1,
              })}
            >
              <Text style={{ color: c.onFill, fontWeight: "800" }}>
                {join.isPending ? "Sending request…" : "Acknowledge and request"}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </ScreenBackground>
  );
}
