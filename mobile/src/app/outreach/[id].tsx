import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOutreachEvents, useVolunteer } from "@/api/account";
import { AppText as Text } from "@/components/app-text";
import { AppTextInput } from "@/components/app-text-input";
import { PinHeader } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { pin } from "@/theme/pin";
import { buttonLabel as BUTTON_LABEL } from "@/theme/type";

const ORANGE = "#EC5800";

export default function OutreachDetailScreen() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const events = useOutreachEvents();
  const volunteer = useVolunteer(id);
  const event = events.data?.find((item) => item.id === id);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const join = {
    isPending: volunteer.isPending,
    mutate: () =>
      volunteer.mutate(
        { emergencyContactName: contactName, emergencyContactPhone: contactPhone },
        {
          onSuccess: () =>
            toast({
              title: "Request received",
              detail: "The outreach team will confirm the place privately.",
              tone: "success",
            }),
          onError: (error) =>
            toast({ title: "Could not request a place", detail: errorText(error), tone: "error" }),
        },
      ),
  };
  const withdraw = { isPending: volunteer.isPending, mutate: () => volunteer.mutate(null) };
  if (!event)
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader title="outreach" />
        <View style={styles.missing}>
          <Text selectable style={[styles.body, { textAlign: "center" }]}>
            {events.isLoading ? "Loading outreach…" : "This outreach is not available."}
          </Text>
        </View>
      </View>
    );
  const hasRequest = Boolean(event.volunteerStatus);
  const invalid = contactName.trim().length < 2 || contactPhone.trim().length < 5;
  const sendDisabled = join.isPending || invalid;
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="outreach" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 40,
          gap: 28,
        }}
      >
        <View style={{ gap: 8, paddingTop: 8 }}>
          <Text style={[styles.eyebrow, event.status === "completed" && { color: pin.muted }]}>
            {event.status === "completed" ? "Completed" : "Confirmed"}
          </Text>
          <Text selectable accessibilityRole="header" style={styles.display}>
            {event.title}
          </Text>
          <Text selectable style={styles.body}>
            {event.summary}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{event.partnerName}</Text>
          <Text selectable style={styles.bodyText}>
            {event.publicLocation}
          </Text>
          <Text selectable style={styles.caption}>
            {event.safeguardingNote}
          </Text>
        </View>

        {event.needs.length ? (
          <View style={{ gap: 10 }}>
            <Text accessibilityRole="header" style={styles.section}>
              What the partner requested
            </Text>
            {event.needs.map((need) => (
              <View key={need} style={{ flexDirection: "row", gap: 10 }}>
                <View style={styles.bullet} />
                <Text selectable style={[styles.body, { flex: 1 }]}>
                  {need}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {hasRequest ? (
          <View style={{ gap: 14 }}>
            <Text selectable style={styles.bodyText}>
              Your volunteer status:{" "}
              <Text style={{ fontWeight: "600", color: ORANGE }}>{event.volunteerStatus}</Text>
            </Text>
            {["requested", "waitlisted"].includes(event.volunteerStatus || "") ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Withdraw request"
                accessibilityState={{ disabled: withdraw.isPending }}
                disabled={withdraw.isPending}
                onPress={() => withdraw.mutate()}
                style={({ pressed }) => [
                  styles.button,
                  styles.outlined,
                  (pressed || withdraw.isPending) && { opacity: 0.6 },
                ]}
              >
                <Text style={styles.buttonLabel}>Withdraw request</Text>
              </Pressable>
            ) : null}
          </View>
        ) : event.status === "confirmed" ? (
          <View style={{ gap: 12 }}>
            <Text accessibilityRole="header" style={styles.section}>
              Request a volunteer place
            </Text>
            <AppTextInput
              value={contactName}
              textContentType="name"
              autoComplete="name"
              autoCapitalize="words"
              accessibilityLabel="Emergency contact name"
              onChangeText={setContactName}
              placeholder="Emergency contact name"
              placeholderTextColor={pin.muted}
              selectionColor={ORANGE}
              keyboardAppearance="dark"
              style={styles.input}
            />
            <AppTextInput
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              accessibilityLabel="Emergency contact phone"
              placeholder="Emergency contact phone"
              placeholderTextColor={pin.muted}
              selectionColor={ORANGE}
              keyboardAppearance="dark"
              style={styles.input}
            />
            <Text selectable style={styles.caption}>
              By requesting a place, you agree to the safeguarding code. Your emergency contact is
              visible only to authorized outreach leaders.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Acknowledge and request"
              accessibilityState={{ disabled: sendDisabled }}
              disabled={sendDisabled}
              onPress={() => join.mutate()}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: ORANGE, marginTop: 4 },
                (pressed || sendDisabled) && { opacity: 0.5 },
              ]}
            >
              <Text style={styles.buttonLabel}>
                {join.isPending ? "Sending request…" : "Acknowledge and request"}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  eyebrow: { color: ORANGE, fontSize: 13, fontWeight: "600" },
  display: {
    color: pin.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  body: { color: pin.muted, fontSize: 15, lineHeight: 22 },
  bodyText: { color: pin.text, fontSize: 15, lineHeight: 22 },
  caption: { color: pin.muted, fontSize: 13, lineHeight: 18 },
  card: {
    padding: 20,
    gap: 8,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  cardTitle: { color: pin.text, fontSize: 17, fontWeight: "600" },
  section: { color: pin.text, fontSize: 18, fontWeight: "600" },
  bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: ORANGE },
  input: {
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
    color: pin.text,
    fontSize: 16,
    fontFamily: "GoogleSansFlex",
  },
  button: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    borderCurve: "continuous",
  },
  outlined: { borderWidth: 1.5, borderColor: pin.hairline },
  buttonLabel: { ...BUTTON_LABEL, color: pin.text },
});
