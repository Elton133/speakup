import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Chat } from "@/components/chat";
import { PinHeader } from "@/components/pin-ui";
import { useRoomMessages, useSendRoomMessage } from "@/api/social";
import { errorText } from "@/components/toast";
import { pin } from "@/theme/pin";

/** A one-on-one conversation. */
export default function RoomScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const messages = useRoomMessages(id);
  const send = useSendRoomMessage(id);
  const [note, setNote] = useState<string | null>(null);
  const room = messages.data?.pages[0]?.room;
  const lines = useMemo(
    () => (messages.data?.pages.flatMap((p) => p.messages) ?? []).map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, mine: m.fromMe, held: m.held })),
    [messages.data],
  );
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title={room?.with.displayName ?? name ?? "Room"} />
      <Chat
        lines={lines}
        sending={send.isPending}
        placeholder="Message"
        note={note}
        onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && messages.fetchNextPage()}
        onSend={(body) =>
          send.mutate(body, {
            onSuccess: (r) => setNote(r.moderation.status === "held" ? "Your message will be delivered once it's been checked." : null),
            onError: (err) => setNote(errorText(err)),
          })
        }
      />
    </View>
  );
}
