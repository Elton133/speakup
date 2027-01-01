import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Chat, type ChatLine } from "@/components/chat";
import { RoomTop } from "@/components/room-top";
import { RoomLive } from "@/components/room-live";
import { InviteSheet } from "@/components/invite-sheet";
import { RoomInviteSheet } from "@/components/invite-friends-sheet";
import { PeopleGrid, StagePrompt } from "@/components/stage-people";
import { useLiveChannel } from "@/lib/realtime";
import {
  canModerate,
  flattenMessages,
  typingLabel,
  useChannelMessages,
  useDeleteChannelMessage,
  useForum,
  useReactChannelMessage,
  useRoomPeople,
  useSendMessage,
  useToggleMembership,
} from "@/api/forums";
import type { MessageMedia } from "@/api/social";
import { useAuth } from "@/auth/auth-context";
import { errorText, useToast } from "@/components/toast";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/**
 * A room in a foroom, laid out like a Clubhouse room (IMG_9299): it opens as
 * a sheet, the main screen is who's here, and the chat lives in the drawer at
 * the bottom (IMG_9315's message box), which pulls up into the full chat.
 */
export default function RoomScreen() {
  const { user } = useAuth();
  const { id, channelId } = useLocalSearchParams<{ id: string; channelId: string }>();
  const forum = useForum(id, { live: true });
  const messages = useChannelMessages(id, channelId);
  // Live messages and typing over the socket; polling stays as the fallback.
  const liveChannel = useLiveChannel(id, channelId);
  const send = useSendMessage(id ?? "", channelId ?? "");
  const react = useReactChannelMessage(id ?? "", channelId ?? "");
  const remove = useDeleteChannelMessage(id ?? "", channelId ?? "");
  const toast = useToast();
  const people = useRoomPeople(id, channelId);
  const toggle = useToggleMembership();
  const [replyTo, setReplyTo] = useState<ChatLine | null>(null);
  const [sharing, setSharing] = useState(false);
  const [inviting, setInviting] = useState(false);

  const f = forum.data;
  const room = f?.channels.find((c) => c.id === channelId);
  const member = Boolean(f?.viewerRole);
  // Moderators can take down anyone's message; everyone can unsend their own.
  const moderates = canModerate(f);
  const typing = (liveChannel.live ? liveChannel.typing : (room?.typing ?? [])).filter((n) => n !== user?.displayName);

  const lines = useMemo<ChatLine[]>(
    () =>
      flattenMessages(messages.data).map((m) => ({
        id: m.id,
        body: m.body,
        media: m.media,
        reactions: m.reactions,
        createdAt: m.createdAt,
        mine: m.author.id === user?.id,
        author: m.author,
        canDelete: m.author.id === user?.id ? ("unsend" as const) : moderates ? ("delete" as const) : false,
        held: m.held,
        replyTo: m.replyTo ? { authorName: m.replyTo.authorName, body: m.replyTo.body } : null,
      })),
    [messages.data, user?.id, moderates],
  );

  function post(input: { body?: string; media?: MessageMedia }) {
    send.mutate(
      { ...input, replyToId: replyTo?.id },
      {
        onSuccess: () => Haptics.selectionAsync().catch(() => undefined),
        onError: (error) => Alert.alert("That message did not send.", error.message),
      },
    );
    setReplyTo(null);
  }

  const joinBar = (
    <View style={styles.joinRow}>
      <Text style={styles.joinText}>Join this foroom to join the conversation</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={f ? `Join ${f.name}` : "Join"}
        disabled={!f || toggle.isPending}
        onPress={() => {
          if (!f) return;
          Haptics.selectionAsync().catch(() => undefined);
          toggle.mutate({ forumId: f.id, join: true });
        }}
        style={({ pressed }) => [styles.joinButton, pressed && { opacity: 0.8 }]}
      >
        <Text style={styles.joinLabel}>join</Text>
      </Pressable>
    </View>
  );

  const here = people.data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: pin.sheet }}>
      <RoomTop
        forum={f}
        room={room}
        canManage={Boolean(f && (canModerate(f) || room?.hostId === user?.id))}
        onInvite={() => setSharing(true)}
      />
      {/* The main screen is who's here; the chat lives in the drawer. */}
      <ScrollView contentContainerStyle={styles.stage}>
        {f && room ? <RoomLive forumId={f.id} forumName={f.name} channelId={room.id} roomName={room.name} member={member} /> : null}
        <PeopleGrid
          people={here.map((p) => ({ ...p, runs: p.host, away: !p.here }))}
          onPerson={(personId) => router.push({ pathname: "/person/[id]", params: { id: personId, layers: "1" } })}
          onInvite={member ? () => setInviting(true) : undefined}
        />
        {here.length < 3 ? <StagePrompt /> : null}
      </ScrollView>
      <Chat
        stage={{ hint: "be the first to post in the chat" }}
        lines={lines}
        loading={messages.isPending}
        showNames
        sending={send.isPending}
        placeholder={`Message ${room?.name ?? "the room"}`}
        note={typing.length ? typingLabel(typing) : null}
        footer={member ? undefined : joinBar}
        onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && messages.fetchNextPage()}
        onSend={(body) => post({ body })}
        onSendMedia={(media) => post({ media })}
        onReact={member ? (line, emoji) => react.mutate({ messageId: line.id, emoji }) : undefined}
        onReply={member ? setReplyTo : undefined}
        onDelete={(line) =>
          remove.mutate(line.id, {
            onError: (e) => toast({ title: line.mine ? "Couldn't unsend that" : "Couldn't delete that", detail: errorText(e), tone: "error" }),
          })
        }
        replyingTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onTyping={liveChannel.notifyTyping}
        reportKind="message"
      />
      {f ? <InviteSheet forumId={f.id} forumName={f.name} visible={sharing} onClose={() => setSharing(false)} /> : null}
      {f && room ? <RoomInviteSheet forumId={f.id} roomId={room.id} visible={inviting} onClose={() => setInviting(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Room at the bottom for the folded chat drawer.
  stage: { paddingTop: 18, paddingBottom: 220 },
  joinRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingBottom: 4 },
  joinText: { flex: 1, color: pin.muted, fontSize: 15 },
  joinButton: { height: 40, paddingHorizontal: 20, borderRadius: 20, justifyContent: "center", backgroundColor: ORANGE },
  joinLabel: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
});
