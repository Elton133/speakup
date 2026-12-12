import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, View } from "react-native";
import { useAuth } from "@/auth/auth-context";
import { Chat } from "@/components/chat";
import { HeaderIcon, PinHeader } from "@/components/pin-ui";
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
      <PinHeader
        title={circle.data?.name ?? name ?? "Circle"}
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
