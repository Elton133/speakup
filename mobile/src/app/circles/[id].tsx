import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { useAuth } from "@/auth/auth-context";
import { Chat, ChatHeader, ChatIntro } from "@/components/chat";
import { HeaderIcon } from "@/components/pin-ui";
import { useCircle, useCircleMessages, useLeaveCircle, useSendCircleMessage } from "@/api/social";
import { errorText } from "@/components/toast";
import { Logout03Icon } from "@hugeicons/core-free-icons";
import { pin } from "@/theme/pin";

/** A circle's group chat. */
export default function CircleScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { user } = useAuth();
  const circle = useCircle(id);
  const member = Boolean(circle.data?.viewerRole);
  const messages = useCircleMessages(id, member);
  const send = useSendCircleMessage(id);
  const leave = useLeaveCircle(id, circle.data?.viewerRole === "owner");
  const [note, setNote] = useState<string | null>(null);
  const lines = useMemo(
    () =>
      (messages.data?.pages.flatMap((p) => p.messages) ?? []).map((m) => ({
        id: m.id,
        body: m.body,
        createdAt: m.createdAt,
        mine: m.author.id === user?.id,
        author: m.author,
        held: m.held,
      })),
    [messages.data, user?.id],
  );
  const owner = circle.data?.viewerRole === "owner";
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <ChatHeader
        title={circle.data?.name ?? name ?? "Circle"}
        subtitle={circle.data ? `${circle.data.memberCount} ${circle.data.memberCount === 1 ? "member" : "members"}` : undefined}
        avatar={<CircleBadge name={circle.data?.name ?? name ?? "C"} color={circle.data?.color} size={38} />}
        right={
          member ? (
            <HeaderIcon
              icon={Logout03Icon}
              label={owner ? "Delete circle" : "Leave circle"}
              onPress={() =>
                Alert.alert(owner ? "Delete this circle for everyone?" : "Leave this circle?", undefined, [
                  { text: "Cancel", style: "cancel" },
                  { text: owner ? "Delete" : "Leave", style: "destructive", onPress: () => leave.mutate(undefined, { onSuccess: () => router.back() }) },
                ])
              }
            />
          ) : undefined
        }
      />
      <Chat
        lines={lines}
        loading={member && messages.isPending}
        empty={
          <ChatIntro
            avatar={<CircleBadge name={circle.data?.name ?? name ?? "C"} color={circle.data?.color} size={84} />}
            title={`Welcome to ${circle.data?.name ?? "the circle"}`}
            detail="Only members can see what's said here. Kick things off."
          />
        }
        starters={["Hi everyone 👋", "What's everyone up to?", "Glad to be here"]}
        showNames
        sending={send.isPending}
        placeholder={`Message ${circle.data?.name ?? ""}`}
        note={note}
        onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && messages.fetchNextPage()}
        onSend={(body) =>
          send.mutate(body, {
            onSuccess: (r) => setNote(r.moderation.status === "held" ? "Your message will appear once it's been checked." : null),
            onError: (err) => setNote(errorText(err)),
          })
        }
      />
    </View>
  );
}

/** A circle's mark: its colour with the first letter of its name. */
function CircleBadge({ name, color, size }: { name: string; color?: string; size: number }) {
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: color ?? "#EC5800" }]}>
      <Text style={{ color: "#FFFFFF", fontSize: size * 0.42, fontWeight: "700" }}>{name.trim().charAt(0).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: "center", justifyContent: "center", borderCurve: "continuous" },
});
