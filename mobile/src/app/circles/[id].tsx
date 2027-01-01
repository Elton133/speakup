import { ArrowDown01Icon, GlobeIcon, LockIcon, MoreHorizontalIcon, Share03Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { useAuth } from "@/auth/auth-context";
import { Chat, SheetGrabber } from "@/components/chat";
import { ChatLoadError, ChatLoadErrorBar } from "@/components/chat-load-error";
import { CircleInviteSheet } from "@/components/invite-friends-sheet";
import { PeopleGrid, StageNudge, StagePrompt } from "@/components/stage-people";
import { Icon } from "@/components/icon";
import { sk, useCircle, useCircleLink, useDeleteCircleMessage, useCircleMessages, useJoinPublicCircle, useReactCircleMessage, useRespondToCircle, useSendCircleMessage, type Circle } from "@/api/social";
import { errorText } from "@/components/toast";
import { goBack } from "@/lib/navigation";
import { useLiveChat } from "@/lib/realtime";
import { CircleLive } from "@/components/room-live";
import { pin } from "@/theme/pin";
import { ArtShareSheet, CircleArtCard, circleLink } from "@/components/art-share";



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
  const remove = useDeleteCircleMessage(id);
  const live = useLiveChat("circle", member ? id : undefined, sk.circleMessages(id), user?.displayName);
  const runs = circle.data?.viewerRole === "owner" || circle.data?.viewerRole === "admin";
  const join = useJoinPublicCircle(id);
  const respond = useRespondToCircle();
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
        canDelete: m.author.id === user?.id ? ("unsend" as const) : runs ? ("delete" as const) : (false as const),
      })),
    [messages.data, user?.id, runs],
  );
  const c = circle.data;
  const handlers = {
    onSuccess: (r: { moderation: { status: string } }) =>
      setNote(r.moderation.status === "held" ? "Your message will appear once it's been checked." : null),
    onError: (err: Error) => setNote(errorText(err)),
  };

  const openSettings = member ? () => router.push({ pathname: "/circles/[id]/settings", params: { id } } as unknown as Href) : undefined;
  const canRun = c?.viewerRole === "owner" || c?.viewerRole === "admin";
  // Anyone in a public circle can bring friends in; a private one is up to its owner and admins.
  const canInvite = canRun || (member && c?.visibility === "public");
  const [inviting, setInviting] = useState(false);
  const [sharingCircle, setSharingCircle] = useState(false);
  const [noteDismissed, setNoteDismissed] = useState(false);
  const members = (c?.members ?? []).filter((m) => m.status === "active");
  const me = members.find((m) => m.id === user?.id);
  const fresh = !messages.isPending && lines.length === 0;
  // Someone looking into a public circle (from search), or invited to one.
  const invited = !member && members.length > 0 && (c?.members ?? []).some((m) => m.id === user?.id && m.status === "invited");
  const joinBar =
    c && !member ? (
      <View style={styles.joinBar}>
        <Text style={styles.joinText}>{invited ? "you're invited to this circle" : "join to read and post in the chat"}</Text>
        <Pressable
          accessibilityRole="button"
          disabled={join.isPending || respond.isPending}
          onPress={() => {
            Haptics.selectionAsync().catch(() => undefined);
            const done = { onError: (e: Error) => setNote(errorText(e)) };
            if (invited) respond.mutate({ id, accept: true }, { ...done, onSuccess: () => void circle.refetch() });
            else join.mutate(undefined, done);
          }}
          style={({ pressed }) => [styles.joinBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.joinBtnText}>{join.isPending || respond.isPending ? "joining…" : "join circle"}</Text>
        </Pressable>
      </View>
    ) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: pin.sheet }}>
      <CircleTop circle={c} fallbackName={name} onShare={member && link.data ? () => setSharingCircle(true) : undefined} onMore={openSettings} />
      {circle.isError && !c ? (
        <ChatLoadError error={circle.error} onRetry={() => void circle.refetch()} />
      ) : (
        <>
          {/* The main screen is the circle's people; the chat lives in the drawer. */}
          <ScrollView contentContainerStyle={styles.stage}>
            {member && c ? <CircleLive circleId={c.id} circleName={c.name} /> : null}
            {canRun && !noteDismissed && c && !c.description && openSettings ? (
              <StageNudge
                person={me}
                title="add a welcome note?"
                detail="tell people what this circle is for"
                onPress={openSettings}
                onDismiss={() => setNoteDismissed(true)}
              />
            ) : null}
            <PeopleGrid
              people={members.map((m) => ({ ...m, runs: m.role === "owner" || m.role === "admin", tag: m.role === "owner" ? "host" : "admin", party: fresh && m.role === "owner" }))}
              onPerson={(personId) => router.push({ pathname: "/person/[id]", params: { id: personId, layers: "1" } })}
              onInvite={canInvite ? () => setInviting(true) : undefined}
            />
            {members.length < 3 ? <StagePrompt /> : null}
          </ScrollView>
          {member && messages.isError && !messages.data ? (
            <ChatLoadErrorBar error={messages.error} onRetry={() => void messages.refetch()} />
          ) : (
            <Chat
              reportKind="circle_message"
              stage={{ hint: member ? "be the first to post in the chat" : "the chat is for members" }}
              footer={joinBar}
              lines={lines}
              loading={member && messages.isPending}
              showNames
              sending={send.isPending}
              placeholder={`Message ${c?.name ?? ""}`}
              note={live.typing.length ? typingLabel(live.typing) : note}
              onTyping={member ? live.notifyTyping : undefined}
              onDelete={(line) => remove.mutate(line.id, { onError: (err) => setNote(errorText(err)) })}
              onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && messages.fetchNextPage()}
              onSend={(body) => send.mutate(body, handlers)}
              onSendMedia={(media) => send.mutate({ media }, handlers)}
              onReact={(line, emoji) => react.mutate({ messageId: line.id, emoji })}
            />
          )}
        </>
      )}
      <CircleInviteSheet circle={c} visible={inviting} onClose={() => setInviting(false)} />
      {c && link.data ? (
        <ArtShareSheet
          visible={sharingCircle}
          onClose={() => setSharingCircle(false)}
          title="invite to the circle"
          card={<CircleArtCard circle={{ ...c, members: members }} code={link.data} />}
          link={circleLink(link.data)}
          message={`Join my circle “${c.name}” on forooms`}
        />
      ) : null}
    </View>
  );
}

/* ---------------------------------------------------------------- top ---- */

/**
 * The top of the circle sheet, as in a Clubhouse room (IMG_9299): ⌄ to close,
 * share and "✌️ leave" on the right; then public/private with ••• for
 * settings, and the circle's name.
 */
function CircleTop({
  circle,
  fallbackName,
  onShare,
  onMore,
}: {
  circle: Circle | undefined;
  fallbackName?: string;
  onShare?: () => void;
  onMore?: () => void;
}) {
  const isPublic = circle?.visibility === "public";
  return (
    <View style={styles.top}>
      <SheetGrabber />
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowDown01Icon} size={24} color={pin.text} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {onShare ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Share invite link" hitSlop={6} onPress={onShare} style={styles.round}>
            <Icon icon={Share03Icon} size={21} color={pin.text} strokeWidth={1.9} />
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Leave for now" onPress={() => goBack()} style={({ pressed }) => [styles.leave, pressed && { opacity: 0.8 }]}>
          <Text style={styles.leaveText}>✌️ leave</Text>
        </Pressable>
      </View>
      <View style={styles.kindRow}>
        <Icon icon={isPublic ? GlobeIcon : LockIcon} size={18} color={pin.text} strokeWidth={1.8} />
        <Text style={styles.kindText}>{isPublic ? "public" : "private"}</Text>
        <View style={{ flex: 1 }} />
        {onMore ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Circle settings" hitSlop={12} onPress={onMore}>
            <Icon icon={MoreHorizontalIcon} size={24} color={pin.text} strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </View>
      <Pressable accessibilityRole={onMore ? "button" : "header"} disabled={!onMore} onPress={onMore} style={styles.nameRow}>
        <Text numberOfLines={2} style={styles.name}>
          {circle?.name ?? fallbackName ?? "circle"}
        </Text>
        {circle ? (
          <Text style={styles.count}>
            {circle.memberCount} {circle.memberCount === 1 ? "member" : "members"}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

function typingLabel(names: string[]) {
  const firsts = names.map((n) => n.split(" ")[0]);
  if (firsts.length === 1) return `${firsts[0]} is typing…`;
  if (firsts.length === 2) return `${firsts[0]} and ${firsts[1]} are typing…`;
  return "several people are typing…";
}

const styles = StyleSheet.create({
  top: { backgroundColor: pin.sheet, paddingTop: 8, paddingBottom: 6 },
  bar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, marginTop: 4 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  leave: { height: 44, paddingHorizontal: 18, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  leaveText: { color: "#FF5A2E", fontSize: 18, fontWeight: "700" },
  kindRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 26, marginTop: 20 },
  kindText: { color: pin.text, fontSize: 18 },
  nameRow: { paddingHorizontal: 26, marginTop: 8, gap: 2 },
  name: { color: pin.text, fontSize: 26, fontFamily: "TitanOne", lineHeight: 32 },
  count: { color: "#4DA3FF", fontSize: 16 },
  joinBar: { gap: 10, paddingHorizontal: 16, paddingTop: 4 },
  joinText: { color: pin.muted, fontSize: 14, textAlign: "center" },
  joinBtn: { height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", backgroundColor: "#EC5800" },
  joinBtnText: { color: "#FFFFFF", fontSize: 18, fontFamily: "TitanOne", lineHeight: 23 },
  // Room at the bottom for the folded chat drawer.
  stage: { paddingTop: 18, paddingBottom: 220 },
});
