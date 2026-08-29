import { Notification01Icon } from "@hugeicons/core-free-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Pressable, ScrollView, View } from "react-native";
import {
  loadNotificationPreferences,
  updateNotificationPreferences,
  type NotificationPreferences,
} from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import {
  registerForPushNotificationsAsync,
  unregisterPushNotificationsAsync,
} from "@/services/notifications";
import { radius, spacing, type, useColors } from "@/theme";

type PreferenceKey = keyof NotificationPreferences;

const OPTIONS: Array<{
  key: PreferenceKey;
  title: string;
  description: string;
}> = [
  { key: "comments", title: "Responses", description: "When someone joins your conversation" },
  { key: "likes", title: "Lights", description: "When someone carries your thought forward" },
  {
    key: "community",
    title: "SpeakUp notices",
    description: "Important calls, gatherings and updates",
  },
  {
    key: "pushEnabled",
    title: "Push notifications",
    description: "Reach this device when SpeakUp is closed",
  },
];

export default function NotificationSettingsScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const preferences = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: loadNotificationPreferences,
  });
  const save = useMutation({
    mutationFn: async ({
      next,
      changed,
    }: {
      next: NotificationPreferences;
      changed: PreferenceKey;
    }) => {
      if (changed === "pushEnabled") {
        if (next.pushEnabled) await registerForPushNotificationsAsync();
        else await unregisterPushNotificationsAsync();
      }
      await updateNotificationPreferences(next);
      return next;
    },
    onMutate: async ({ next }) => {
      await queryClient.cancelQueries({ queryKey: ["notification-preferences"] });
      const previous = queryClient.getQueryData<NotificationPreferences>([
        "notification-preferences",
      ]);
      queryClient.setQueryData(["notification-preferences"], next);
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous)
        queryClient.setQueryData(["notification-preferences"], context.previous);
      Alert.alert(
        "Could not update notices",
        error instanceof Error ? error.message : "Please try again.",
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["notification-preferences"] }),
  });

  function toggle(key: PreferenceKey) {
    if (!preferences.data || save.isPending) return;
    const next = { ...preferences.data, [key]: !preferences.data[key] };
    save.mutate({ next, changed: key });
  }

  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 80, gap: spacing.xl }}
      >
        <View style={{ gap: spacing.sm }}>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: radius.full,
              backgroundColor: c.fill,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon icon={Notification01Icon} color={c.onFill} />
          </View>
          <Text selectable style={[type.display, { color: c.ink }]}>
            Choose what reaches you.
          </Text>
          <Text selectable style={[type.body, { color: c.grey }]}>
            Keep meaningful movement visible without turning SpeakUp into noise.
          </Text>
        </View>

        <View
          style={{
            overflow: "hidden",
            borderRadius: radius.lg,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: c.line,
            backgroundColor: c.white,
          }}
        >
          {OPTIONS.map((option, index) => {
            const enabled = preferences.data?.[option.key] ?? false;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="switch"
                accessibilityState={{ checked: enabled, disabled: save.isPending }}
                onPress={() => toggle(option.key)}
                style={({ pressed }) => ({
                  minHeight: 78,
                  paddingHorizontal: spacing.md,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.md,
                  borderBottomWidth: index === OPTIONS.length - 1 ? 0 : 1,
                  borderBottomColor: c.line,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: c.ink, fontWeight: "800" }}>{option.title}</Text>
                  <Text style={[type.caption, { color: c.grey }]}>{option.description}</Text>
                </View>
                <View
                  style={{
                    width: 48,
                    height: 28,
                    padding: 3,
                    borderRadius: radius.full,
                    alignItems: enabled ? "flex-end" : "flex-start",
                    justifyContent: "center",
                    backgroundColor: enabled ? c.signal : c.surfaceMuted,
                    borderWidth: enabled ? 0 : 1,
                    borderColor: c.line,
                  }}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: radius.full,
                      backgroundColor: c.white,
                    }}
                  />
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text selectable style={[type.caption, { color: c.grey, textAlign: "center" }]}>
          You can always find your full notice history inside SpeakUp.
        </Text>
      </ScrollView>
    </ScreenBackground>
  );
}
