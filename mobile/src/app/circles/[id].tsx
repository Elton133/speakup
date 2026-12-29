import { Add01Icon } from "@hugeicons/core-free-icons";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { useAuth } from "@/auth/auth-context";
import { Chat, PrivateChatHeader } from "@/components/chat";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { useCircle, useCircleLink, useCircleMessages, useReactCircleMessage, useSendCircleMessage, type Circle } from "@/api/social";
import { errorText } from "@/components/toast";
import { pin } from "@/theme/pin";

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

/** Shares the circle's invite link. */
function shareCircle(circle: Circle | undefined, code: string | undefined) {
  if (!circle || !code) return;
  const url = `${WEB}/c/${code}`;
  Share.share({ message: `Join my circle “${circle.name}” on forooms: ${url}`, url }).catch(() => undefined);
}

/** A circle's group chat. */
export default function CircleScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { user } = useAuth();
  const circle = useCircle(id);
  const member = Boolean(circle.data?.viewerRole);
  const link = useCircleLink(id, member);
  const messages = useCircleMessages(id, member);
  const send = useSendCircleMessage(id);
  const react = useReactCircleMessage(id);
  const [note, setNote] = useState<string | null>(null);
  const lines = useMemo(
    () =>
      (messages.data?.pages.flatMap((p) => p.messages) ?? []).map((m) => ({
        id: m.id,
        body: m.body,
        media: m.media,
        reactions: m.reactions,
        createdAt: m.createdAt,
        mine: m.author.id === user?.id,
        author: m.author,
        held: m.held,
      })),
    [messages.data, user?.id],
  );
  const c = circle.data;
  const handlers = {
    onSuccess: (r: { moderation: { status: string } }) =>
      setNote(r.moderation.status === "held" ? "Your message will appear once it's been checked." : null),
    onError: (err: Error) => setNote(errorText(err)),
  };

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PrivateChatHeader
        title={c?.name ?? name ?? "Circle"}
        subtitle={c ? `${c.visibility === "public" ? "public" : "private"} · ${c.memberCount} ${c.memberCount === 1 ? "member" : "members"}` : undefined}
        onShare={member ? () => shareCircle(c, link.data) : undefined}
        onMore={member ? () => router.push({ pathname: "/circles/[id]/settings", params: { id } } as unknown as Href) : undefined}
      />
      <Chat
        lines={lines}
        loading={member && messages.isPending}
        empty={<CircleWelcome circle={c} onInvite={() => shareCircle(c, link.data)} />}
        starters={["Hi everyone 👋", "What's everyone up to?", "Glad to be here"]}
        showNames
        sending={send.isPending}
        placeholder={`Message ${c?.name ?? ""}`}
        note={note}
        onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && messages.fetchNextPage()}
        onSend={(body) => send.mutate(body, handlers)}
        onSendMedia={(media) => send.mutate({ media }, handlers)}
        onReact={(line, emoji) => react.mutate({ messageId: line.id, emoji })}
      />
    </View>
  );
}

/**
 * The start of a circle: who's in, a dashed "invite friend" tile that shares
 * the link, and a nudge to bring people in.
 */
function CircleWelcome({ circle, onInvite }: { circle: Circle | undefined; onInvite: () => void }) {
  const members = (circle?.members ?? []).filter((m) => m.status === "active");
  return (
    <View style={styles.welcome}>
      <View style={styles.grid}>
        {members.slice(0, 7).map((m) => (
          <View key={m.id} style={styles.member}>
            <PinAvatar name={m.displayName} color={m.avatarColor} url={m.avatarUrl} size={76} />
            <Text numberOfLines={1} style={styles.memberName}>
              {m.role === "owner" ? "★ " : m.role === "admin" ? "✦ " : ""}
              {m.displayName.split(" ")[0]}
            </Text>
          </View>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Invite a friend" onPress={onInvite} style={styles.member}>
          <View style={styles.inviteTile}>
            <Icon icon={Add01Icon} size={28} color={pin.muted} strokeWidth={1.6} />
          </View>
          <Text style={[styles.memberName, { color: pin.muted }]}>invite friend</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>invite friends in whenever you&apos;re ready!</Text>
      <Text style={styles.detail}>bring a few friends in to get things going.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { alignItems: "center", gap: 10, paddingHorizontal: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 18, marginBottom: 18 },
  member: { width: 84, alignItems: "center", gap: 6 },
  memberName: { color: pin.text, fontSize: 13, fontWeight: "700", maxWidth: 84 },
  inviteTile: { width: 76, height: 76, borderRadius: 38, borderWidth: 2, borderStyle: "dashed", borderColor: "#5A5A55", alignItems: "center", justifyContent: "center" },
  title: { color: pin.text, fontSize: 18, fontWeight: "800", textAlign: "center" },
  detail: { color: pin.muted, fontSize: 15, textAlign: "center" },
});
