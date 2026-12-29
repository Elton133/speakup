import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Chat, ChatHeader, ChatIntro } from "@/components/chat";
import { PinAvatar } from "@/components/pin-ui";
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
  const them = room?.with;
  const first = (them?.displayName ?? name ?? "them").split(" ")[0];
  const lines = useMemo(
    () => (messages.data?.pages.flatMap((p) => p.messages) ?? []).map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, mine: m.fromMe, held: m.held })),
    [messages.data],
  );
  const openProfile = them ? () => router.push({ pathname: "/member/[id]", params: { id: them.id } }) : undefined;
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <ChatHeader
        title={them?.displayName ?? name ?? "Room"}
        subtitle={them ? `@${them.handle}` : undefined}
        avatar={them ? <PinAvatar name={them.displayName} color={them.avatarColor} url={them.avatarUrl} size={38} /> : undefined}
        onPressTitle={openProfile}
      />
      <Chat
        lines={lines}
        loading={messages.isPending}
        sending={send.isPending}
        placeholder={`Message ${first}`}
        note={note}
        empty={
          <ChatIntro
            avatar={them ? <PinAvatar name={them.displayName} color={them.avatarColor} url={them.avatarUrl} size={84} /> : null}
            title={`Say hi to ${first}`}
            detail="This is the start of your conversation. Only the two of you can see it."
          />
        }
        starters={["Hey 👋", "How's your week going?", "Loved your last post"]}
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
