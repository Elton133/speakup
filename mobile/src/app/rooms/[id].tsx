import { UserAdd01Icon } from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Chat, ChatIntro, PrivateChatHeader } from "@/components/chat";
import { ChatLoadError } from "@/components/chat-load-error";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { useSetBlocked } from "@/api/account";
import { sk, useDeclineRoom, useMuteRoom, useReactRoomMessage, useRoomMessages, useSendRoomMessage, useUnsendRoomMessage } from "@/api/social";
import { useAuth } from "@/auth/auth-context";
import { useLiveChat } from "@/lib/realtime";
import { useToggleFollow } from "@/api/users";
import { api } from "@/lib/api-client";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** A one-on-one conversation. */
export default function RoomScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const toast = useToast();
  const client = useQueryClient();
  const messages = useRoomMessages(id);
  const send = useSendRoomMessage(id);
  const react = useReactRoomMessage(id);
  const unsend = useUnsendRoomMessage(id);
  const { user } = useAuth();
  const live = useLiveChat("dm", id, sk.room(id), user?.displayName);
  const follow = useToggleFollow();
  const block = useSetBlocked();
  const mute = useMuteRoom(id);
  const decline = useDeclineRoom();
  const [note, setNote] = useState<string | null>(null);
  const room = messages.data?.pages[0]?.room;
  const them = room?.with;
  const first = (them?.displayName ?? name ?? "them").split(" ")[0];
  const lines = useMemo(
    () =>
      (messages.data?.pages.flatMap((p) => p.messages) ?? []).map((m) => ({
        id: m.id,
        body: m.body,
        media: m.media,
        reactions: m.reactions,
        createdAt: m.createdAt,
        mine: m.fromMe,
        held: m.held,
        canDelete: m.fromMe ? ("unsend" as const) : (false as const),
      })),
    [messages.data],
  );
  const openProfile = them ? () => router.push({ pathname: "/member/[id]", params: { id: them.id } }) : undefined;

  const handlers = {
    onSuccess: (r: { moderation: { status: string } }) =>
      setNote(r.moderation.status === "held" ? "Your message will be delivered once it's been checked." : null),
    onError: (err: Error) => setNote(errorText(err)),
  };

  function menu() {
    if (!them) return;
    const muted = Boolean(room?.muted);
    const options: { label: string; destructive?: boolean; run: () => void }[] = [
      { label: "View profile", run: () => openProfile?.() },
      {
        label: muted ? "Unmute" : "Mute",
        run: () =>
          mute.mutate(!muted, {
            onSuccess: () => {
              Haptics.selectionAsync().catch(() => undefined);
              toast({ title: muted ? "Unmuted" : `Muted ${first}`, detail: muted ? undefined : "No sounds or alerts from this chat. It still shows when there's something new." });
            },
            onError: (e) => toast({ title: "Couldn't change that", detail: errorText(e), tone: "error" }),
          }),
      },
      ...(room?.request
        ? [
            {
              label: "Decline request",
              destructive: true,
              run: () =>
                decline.mutate(id, {
                  onSuccess: () => {
                    toast({ title: "Request declined" });
                    router.back();
                  },
                  onError: (e) => toast({ title: "Couldn't decline that", detail: errorText(e), tone: "error" }),
                }),
            },
          ]
        : []),
      {
        label: `Block ${first}`,
        destructive: true,
        run: () =>
          Alert.alert(`Block ${them.displayName}?`, "They won't be able to message you or see your posts.", [
            { text: "Cancel", style: "cancel" },
            {
              text: "Block",
              style: "destructive",
              onPress: () => block.mutate({ userId: them.id, blocked: true }, { onSuccess: () => router.back() }),
            },
          ]),
      },
      {
        label: "Delete chat",
        destructive: true,
        run: () =>
          api(`/rooms/${id}`, { method: "DELETE" })
            .then(() => {
              void client.invalidateQueries({ queryKey: ["rooms"] });
              router.back();
            })
            .catch((e) => toast({ title: "Couldn't delete the chat", detail: errorText(e), tone: "error" })),
      },
    ];
    const labels = [...options.map((o) => o.label), "Cancel"];
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: labels,
          cancelButtonIndex: options.length,
          destructiveButtonIndex: options.flatMap((o, i) => (o.destructive ? [i] : [])),
          userInterfaceStyle: "dark",
        },
        (i) => {
          if (i < options.length) options[i]!.run();
        },
      );
    } else {
      Alert.alert(them.displayName, undefined, [
        ...options.map((o) => ({ text: o.label, style: o.destructive ? ("destructive" as const) : ("default" as const), onPress: o.run })),
        { text: "Cancel", style: "cancel" as const },
      ]);
    }
  }

  // They wrote first and you don't follow them yet: follow back to reply.
  const requestBar =
    room?.request && them ? (
      <View style={styles.request}>
        <Text style={styles.requestText}>
          <Text style={{ fontWeight: "700", color: pin.text }}>{first}</Text> wants to chat. Follow back to reply.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Follow ${them.displayName} back`}
          disabled={follow.isPending}
          onPress={() => {
            Haptics.selectionAsync().catch(() => undefined);
            follow.mutate(
              { userId: them.id, handle: them.handle, on: true },
              {
                onSuccess: () => {
                  void client.invalidateQueries({ queryKey: ["rooms"] });
                  void messages.refetch();
                },
                onError: (e) => toast({ title: "Couldn't follow back", detail: errorText(e), tone: "error" }),
              },
            );
          }}
          style={({ pressed }) => [styles.followBack, pressed && { opacity: 0.85 }]}
        >
          <Icon icon={UserAdd01Icon} size={16} color="#FFFFFF" strokeWidth={2} />
          <Text style={styles.followBackText}>follow back</Text>
        </Pressable>
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PrivateChatHeader
        title={them?.displayName ?? name ?? "Chat"}
        subtitle={them ? `@${them.handle} · ${room?.muted ? "muted" : "tap for profile"}` : undefined}
        avatar={them ? <PinAvatar name={them.displayName} color={them.avatarColor} url={them.avatarUrl} size={38} /> : undefined}
        locked={room ? !room.followsYou : false}
        onPressTitle={openProfile}
        onMore={them ? menu : undefined}
      />
      {messages.isError && !messages.data ? (
        <ChatLoadError error={messages.error} onRetry={() => void messages.refetch()} />
      ) : (
        <Chat
          reportKind="room_message"
          lines={lines}
          loading={messages.isPending}
          sending={send.isPending}
          placeholder={`Message ${first}`}
          note={live.typing.length ? `${first} is typing…` : room?.pending ? `${first} doesn't follow you yet, so your messages wait in their requests.` : note}
          footer={requestBar}
          empty={
            <ChatIntro
              avatar={them ? <PinAvatar name={them.displayName} color={them.avatarColor} url={them.avatarUrl} size={84} /> : null}
              title={`Say hi to ${first}`}
              detail="This is the start of your conversation. Only the two of you can see it."
            />
          }
          starters={room?.request ? undefined : ["Hey 👋", "How's your week going?", "Loved your last post"]}
          onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && messages.fetchNextPage()}
          onSend={(body) => send.mutate(body, handlers)}
          onSendMedia={(media) => send.mutate({ media }, handlers)}
          onReact={(line, emoji) => react.mutate({ messageId: line.id, emoji })}
          onTyping={live.notifyTyping}
          onDelete={(line) => unsend.mutate(line.id, { onError: (err) => toast({ title: "Couldn't unsend that", detail: errorText(err), tone: "error" }) })}
          seenAt={messages.data?.pages[0]?.seenAt ?? null}
          backgroundSeed={id}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  request: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, backgroundColor: "#121212" },
  requestText: { flex: 1, color: pin.muted, fontSize: 14, lineHeight: 19 },
  followBack: { flexDirection: "row", alignItems: "center", gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: ORANGE },
  followBackText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
});
