import {
  ArrowDown01Icon,
  BubbleChatIcon,
  FavouriteIcon,
  Mic01Icon,
  MicOff01Icon,
  MoreHorizontalIcon,
  Share08Icon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, FadeInDown, Keyframe, LinearTransition, useReducedMotion, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { ForumMark } from "@/components/forum-art";
import { ReportSheet } from "@/components/report-sheet";
import { LIVE_CAPACITIES, LIVE_REACTIONS } from "@/api/live";
import { useLive, type FloatingReaction, type LivePerson } from "@/live/session";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";
import { buttonLabel } from "@/theme/type";

const ORANGE = "#EC5800";
const EDGE = "#262626";
const SURFACE = "#121212";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

/** Faces in a room are rounded squares, not circles: about a third of their size. */
const cornerOf = (size: number) => Math.round(size * 0.32);

/**
 * A live audio room. The host and the people they invite up are on stage;
 * everyone else listens, chats, reacts and can ask to speak. Swiping down (or
 * the chevron) keeps you in the room: the mini bar brings you back.
 */
export default function LiveRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const live = useLive();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const asked = useRef(false);
  const [details, setDetails] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [picking, setPicking] = useState(false);

  // Set when joining fails (the room ended, or you can't be in it), so the
  // screen says so instead of spinning forever.
  const [failed, setFailed] = useState(false);

  // Join once, on arrival, unless this is already the room you're in (live,
  // or just ended). Never again by itself: when the room ends while this
  // screen is open, it shows the summary rather than trying to rejoin.
  const here = live.room?.id === id;
  const { join, supported } = live;
  useEffect(() => {
    if (!id || asked.current || !supported) return;
    asked.current = true;
    if (here) return;
    void join(id).then((ok) => {
      if (!ok) setFailed(true);
    });
  }, [id, here, join, supported]);

  function retry() {
    setFailed(false);
    void join(id).then((ok) => {
      if (!ok) setFailed(true);
    });
  }

  if (!supported) {
    return (
      <Shell insets={insets}>
        <Message
          title="update forooms to join live rooms"
          detail="Live rooms need the newest version of the app. Update it from the App Store or Play Store, then come back."
        />
      </Shell>
    );
  }

  if (live.status === "ended" && here) {
    const reason = live.endReason;
    return (
      <Shell insets={insets}>
        <Message
          title={reason === "removed" ? "the host removed you" : reason === "left" ? "you left the room" : reason === "error" ? "the connection dropped" : "this room has ended"}
          detail={reason === "error" ? "Check your connection and try joining again." : "Thanks for pulling up a seat."}
          action={reason === "error" ? { label: "try again", onPress: retry } : undefined}
          onDone={() => {
            live.reset();
            goBack();
          }}
        />
      </Shell>
    );
  }

  // Full: ask the people running it for a seat, or try again in a bit.
  if (failed && live.full?.id === id && live.status !== "connecting") {
    const { full } = live;
    return (
      <Shell insets={insets}>
        <Message
          title="this room is full"
          detail={
            full.asked
              ? "You asked for a seat. We'll let you know as soon as there's room."
              : `It's at ${full.capacity} people. Ask for a seat and the host gets a nudge to make the room bigger.`
          }
          action={full.asked ? { label: "try again", onPress: retry } : { label: "ask for a seat", onPress: () => void live.askForSeat() }}
        />
      </Shell>
    );
  }

  if (failed && live.status !== "connecting") {
    return (
      <Shell insets={insets}>
        <Message title="couldn't join this room" detail="It may have ended, or you can't be in it. Check your connection and try again." action={{ label: "try again", onPress: retry }} />
      </Shell>
    );
  }

  if (!here || live.status === "connecting" || live.status === "idle") {
    return (
      <Shell insets={insets}>
        <View style={styles.center}>
          <ActivityIndicator color={pin.text} />
          <Text style={styles.connecting}>pulling up a seat…</Text>
        </View>
      </Shell>
    );
  }

  const room = live.room!;
  const stage = live.people.filter((p) => p.role !== "listener");
  const audience = live.people.filter((p) => p.role === "listener");
  const hands = audience.filter((p) => p.hand);
  const isHost = live.role === "host";
  // The host, or a moderator of the foroom the live is in.
  const runs = live.manages;
  const onStage = live.role !== "listener";
  const me = live.people.find((p) => p.me);
  const speakerW = (width - 32 - 2 * 16) / 3;
  const listenerW = (width - 32 - 3 * 14) / 4;
  const last = live.chat.at(-1);

  function share() {
    const url = `${WEB}/live/${room.id}`;
    void Share.share(Platform.OS === "ios" ? { url, message: `Join me live on Forooms: ${room.title}` } : { message: `Join me live on Forooms: ${room.title}\n${url}` });
  }

  function openPerson(person: LivePerson) {
    router.push({ pathname: "/person/[id]", params: { id: person.id, layers: "1" } });
  }

  function manage(person: LivePerson) {
    if (person.me || !runs || person.role === "host") {
      if (!person.me) openPerson(person);
      return;
    }
    const options = [
      { label: "View profile", run: async () => openPerson(person) },
      ...(person.role !== "listener" && person.micOn ? [{ label: "Mute mic", run: () => live.muteMic(person.id) }] : []),
      person.role === "speaker"
        ? { label: "Move to listeners", run: () => live.setSpeaker(person.id, false) }
        : { label: "Invite to speak", run: () => live.setSpeaker(person.id, true) },
      { label: "Remove from room", run: () => live.remove(person.id) },
    ];
    const labels = [...options.map((o) => o.label), "Cancel"];
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: person.name, options: labels, destructiveButtonIndex: options.length - 1, cancelButtonIndex: options.length, userInterfaceStyle: "dark" },
        (i) => {
          if (i < options.length) void options[i]!.run();
        },
      );
    } else {
      Alert.alert(person.name, undefined, [
        ...options.map((o, i) => ({ text: o.label, style: i === options.length - 1 ? ("destructive" as const) : ("default" as const), onPress: () => void o.run() })),
        { text: "Cancel", style: "cancel" as const },
      ]);
    }
  }

  // The host and moderators can make the room bigger (or smaller), except a circle's, which fits everyone.
  const canResize = runs && !room.circle;
  function resize() {
    const current = room.capacity ?? 50;
    const sizes = LIVE_CAPACITIES.filter((n) => n !== current);
    const labels = [...sizes.map((n) => `${n} people${n > current ? "" : " (no new seats)"}`), "Cancel"];
    const pick = (i: number) => {
      const n = sizes[i];
      if (n) void live.setCapacity(n);
    };
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: `Room size: ${current}`, message: "Raising it lets in everyone who asked for a seat.", options: labels, cancelButtonIndex: sizes.length, userInterfaceStyle: "dark" },
        pick,
      );
    } else {
      Alert.alert(`Room size: ${current}`, "Raising it lets in everyone who asked for a seat.", [
        ...sizes.map((n, i) => ({ text: labels[i]!, onPress: () => pick(i) })),
        { text: "Cancel", style: "cancel" as const },
      ]);
    }
  }

  function endRoom() {
    Alert.alert("End the room?", "Everyone will be disconnected.", [
      { text: "Cancel", style: "cancel" },
      { text: "End room", style: "destructive", onPress: () => void live.end() },
    ]);
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 6 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Minimise. You stay in the room" hitSlop={8} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowDown01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Share the room" hitSlop={6} onPress={share} style={styles.round}>
          <Icon icon={Share08Icon} size={19} color={pin.text} strokeWidth={1.9} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isHost ? "End the room" : "Leave quietly"}
          onPress={isHost ? endRoom : () => void live.leave()}
          style={({ pressed }) => [styles.leave, pressed && { opacity: 0.8 }]}
        >
          <Text maxFontSizeMultiplier={1.2} style={styles.leaveText}>
            ✌️ {isHost ? "end" : "leave"}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 170 }}>
        <Animated.View entering={reduced ? undefined : FadeInDown.duration(320)}>
          <View style={styles.metaRow}>
            <View style={styles.liveTag}>
              <View style={styles.liveDot} />
              <Text maxFontSizeMultiplier={1.2} style={styles.liveTagText}>
                live{room.topic ? ` · ${room.topic.toLowerCase()}` : ""}
              </Text>
            </View>
            <Text style={styles.count}>
              {canResize ? `${live.people.length}/${room.capacity ?? 50}` : live.people.length} in the room
            </Text>
            <View style={{ flex: 1 }} />
            <Pressable accessibilityRole="button" accessibilityLabel="Room details" hitSlop={10} onPress={() => setDetails(true)}>
              <Icon icon={MoreHorizontalIcon} size={24} color={pin.text} strokeWidth={2} />
            </Pressable>
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            {room.title}
          </Text>
          {room.forum && room.channel ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`In ${room.forum.name}, room ${room.channel.name}. Open the foroom`}
              onPress={() => router.push({ pathname: "/forum/[id]", params: { id: room.forum!.id } })}
              style={styles.placeRow}
            >
              <ForumMark name={room.forum.name} avatarUrl={room.forum.avatarUrl} coverUrl={room.forum.coverUrl} size={22} />
              <Text numberOfLines={1} style={[styles.placeText, { flexShrink: 1 }]}>
                {room.forum.name} · #{room.channel.name}
              </Text>
            </Pressable>
          ) : null}
          {/* Listening without being in the foroom: one tap to join it. */}
          {room.forum && room.forum.member === false ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Join ${room.forum.name}`}
              onPress={() => void live.joinForum()}
              style={({ pressed }) => [styles.joinForum, pressed && { opacity: 0.85 }]}
            >
              <Text numberOfLines={1} style={styles.joinForumText}>
                + join {room.forum.name}
              </Text>
            </Pressable>
          ) : null}
          {room.circle ? (
            <Text numberOfLines={1} style={[styles.placeText, { marginTop: 8 }]}>
              🔒 just for {room.circle.name}
            </Text>
          ) : null}
          {canResize && live.seats.waiting > 0 ? (
            <Animated.View entering={reduced ? undefined : FadeInDown.duration(220)} style={styles.seats}>
              <Text style={styles.seatsText}>
                {live.seats.waiting === 1 && live.seats.latest
                  ? `${live.seats.latest.split(" ")[0]} wants a seat`
                  : `${live.seats.waiting} people want a seat`}
                {` · full at ${room.capacity ?? 50}`}
              </Text>
              <Pressable accessibilityRole="button" onPress={resize} style={({ pressed }) => [styles.invite, pressed && { opacity: 0.85 }]}>
                <Text style={styles.inviteText}>make room</Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </Animated.View>

        <View style={[styles.grid, { gap: 16, marginTop: 22 }]}>
          {stage.map((p) => (
            <Animated.View key={p.id} layout={reduced ? undefined : LinearTransition.duration(220)} entering={reduced ? undefined : FadeIn.duration(220)}>
              <Face person={p} size={speakerW} onPress={() => manage(p)} stage />
            </Animated.View>
          ))}
        </View>

        {runs && hands.length ? (
          <>
            <Text style={styles.section}>hands up · {hands.length}</Text>
            <View style={{ gap: 8 }}>
              {hands.map((p) => (
                <View key={p.id} style={styles.handRow}>
                  <PinAvatar name={p.name} color={p.avatarColor} url={p.avatarUrl} size={40} radius={cornerOf(40)} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={styles.handName}>
                      {p.name}
                    </Text>
                    {p.handle ? <Text style={styles.handHandle}>@{p.handle}</Text> : null}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Invite ${p.name} to speak`}
                    onPress={() => void live.setSpeaker(p.id, true)}
                    style={({ pressed }) => [styles.invite, pressed && { opacity: 0.85 }]}
                  >
                    <Text style={styles.inviteText}>invite up</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </>
        ) : null}

        <Text style={styles.section}>listening · {audience.length}</Text>
        {audience.length ? (
          <View style={[styles.grid, { gap: 14 }]}>
            {audience.map((p) => (
              <Animated.View key={p.id} layout={reduced ? undefined : LinearTransition.duration(220)} entering={reduced ? undefined : FadeIn.duration(220)}>
                <Face person={p} size={listenerW} onPress={() => manage(p)} />
              </Animated.View>
            ))}
          </View>
        ) : (
          <Text style={styles.empty}>no one&apos;s listening yet. share the room to bring people in.</Text>
        )}
      </ScrollView>

      <Reactions items={live.reactions} reduced={reduced} bottom={insets.bottom + 92} />

      {/* The latest chat line, then what you can do. */}
      <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        {last ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open the room chat" onPress={() => router.push("/live/chat")} style={styles.lastLine}>
            <PinAvatar name={last.author.displayName} color={last.author.avatarColor} url={last.author.avatarUrl} size={24} radius={8} />
            <Text numberOfLines={2} style={styles.lastText}>
              <Text style={styles.lastName}>{last.author.displayName.split(" ")[0]} </Text>
              {last.body}
            </Text>
          </Pressable>
        ) : null}

        {picking ? (
          <Animated.View entering={reduced ? undefined : FadeInDown.duration(160)} style={styles.picker}>
            {LIVE_REACTIONS.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={`React ${emoji}`}
                hitSlop={4}
                onPress={() => live.react(emoji)}
                style={({ pressed }) => [styles.pickerItem, pressed && { transform: [{ scale: 1.25 }] }]}
              >
                <Text maxFontSizeMultiplier={1} style={{ fontSize: 26 }}>
                  {emoji}
                </Text>
              </Pressable>
            ))}
          </Animated.View>
        ) : null}

        <View style={styles.dockRow}>
          {onStage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={live.micOn ? "Mute" : "Unmute"}
              accessibilityState={{ selected: live.micOn }}
              onPress={() => void live.toggleMic()}
              style={({ pressed }) => [styles.primary, live.micOn ? styles.primaryOn : styles.primaryMuted, pressed && { transform: [{ scale: 0.97 }] }]}
            >
              <Icon icon={live.micOn ? Mic01Icon : MicOff01Icon} size={20} color={live.micOn ? "#000000" : pin.text} strokeWidth={2} />
              <Text style={[styles.primaryText, live.micOn && { color: "#000000" }]}>{live.micOn ? "you're live" : "tap to talk"}</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={me?.hand ? "Lower your hand" : "Ask to speak"}
              accessibilityState={{ selected: Boolean(me?.hand) }}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                void live.setHand(!me?.hand);
              }}
              style={({ pressed }) => [styles.primary, me?.hand ? styles.primaryMuted : styles.primaryAsk, pressed && { transform: [{ scale: 0.97 }] }]}
            >
              <Text maxFontSizeMultiplier={1} style={{ fontSize: 18 }}>
                ✋
              </Text>
              <Text style={styles.primaryText}>{me?.hand ? "hand raised" : "ask to speak"}</Text>
            </Pressable>
          )}
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Room chat" onPress={() => router.push("/live/chat")} style={styles.dockRound}>
            <Icon icon={BubbleChatIcon} size={22} color={pin.text} strokeWidth={1.8} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={picking ? "Close reactions" : "React"}
            accessibilityState={{ expanded: picking }}
            onPress={() => setPicking((p) => !p)}
            style={[styles.dockRound, picking && { backgroundColor: "#FFFFFF" }]}
          >
            <Icon icon={FavouriteIcon} size={22} color={picking ? "#000000" : pin.text} strokeWidth={1.8} filled={picking} />
          </Pressable>
        </View>
      </View>

      <PinSheet visible={details} onClose={() => setDetails(false)} title="room details">
        <View style={styles.details}>
          <View style={styles.group}>
            <Row label="share room" onPress={() => (setDetails(false), share())} />
            {live.role === "speaker" && me ? <Row label="move back to listening" onPress={() => (setDetails(false), void live.setSpeaker(me.id, false))} /> : null}
            {!isHost ? <Row label="report room" onPress={() => (setDetails(false), setTimeout(() => setReporting(true), 300))} /> : null}
          </View>
          {canResize ? (
            <View style={styles.group}>
              <Row label={`room size · ${room.capacity ?? 50}`} onPress={() => (setDetails(false), setTimeout(resize, 300))} />
            </View>
          ) : null}
          {runs ? (
            <View style={styles.group}>
              <Row label="end room for everyone" danger onPress={() => (setDetails(false), endRoom())} />
            </View>
          ) : null}
        </View>
      </PinSheet>
      <ReportSheet post={null} target={{ type: "live_room", id: room.id, noun: "room" }} visible={reporting} onClose={() => setReporting(false)} />
    </View>
  );
}

/**
 * A face in the room: a rounded square, never a circle. On stage it carries
 * the name under it, a tight orange edge while they talk and a muted badge.
 */
function Face({ person, size, onPress, stage }: { person: LivePerson; size: number; onPress: () => void; stage?: boolean }) {
  const radius = cornerOf(size);
  const label = `${person.name}${person.role === "host" ? ", host" : ""}${person.speaking ? ", speaking" : ""}${stage && !person.micOn ? ", muted" : ""}${person.hand ? ", hand raised" : ""}`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: size, alignItems: "center", gap: 6 }}>
      <View>
        <PinAvatar name={person.name} color={person.avatarColor} url={person.avatarUrl} size={size} radius={radius} />
        {/* The talking edge sits right on the photo: no gap. */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: radius,
              borderCurve: "continuous",
              borderWidth: 3,
              borderColor: person.speaking ? ORANGE : "transparent",
              transitionProperty: "borderColor",
              transitionDuration: "140ms",
            },
          ]}
        />
        {stage && !person.micOn ? (
          <View style={styles.muteBadge}>
            <Icon icon={MicOff01Icon} size={12} color="#FFFFFF" strokeWidth={2.2} />
          </View>
        ) : null}
        {person.hand ? (
          <Animated.View entering={ZoomIn.springify().damping(18)} style={styles.handBadge}>
            <Text maxFontSizeMultiplier={1} style={{ fontSize: 13 }}>
              ✋
            </Text>
          </Animated.View>
        ) : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={stage ? styles.stageName : styles.listenerName}>
        {person.me ? "you" : person.name.split(" ")[0]}
      </Text>
      {person.role === "host" ? <Text style={styles.hostTag}>host</Text> : null}
    </Pressable>
  );
}

/** Reactions drift up the right side and fade. */
const RISE = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 0 }, { scale: 0.6 }] },
  12: { opacity: 1, transform: [{ translateY: -24 }, { scale: 1.15 }] },
  100: { opacity: 0, transform: [{ translateY: -300 }, { scale: 1 }] },
}).duration(2400);

function Reactions({ items, reduced, bottom }: { items: FloatingReaction[]; reduced: boolean; bottom: number }) {
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={[styles.reactions, { bottom }]}>
      {items.map((r) => {
        // A steady sideways spread per reaction, so a burst doesn't stack.
        const n = Number(r.key.slice(1)) || 0;
        return (
          <Animated.View key={r.key} entering={RISE} style={{ position: "absolute", bottom: 0, right: 10 + ((n * 23) % 70) }}>
            <Text maxFontSizeMultiplier={1} style={{ fontSize: 30 }}>
              {r.emoji}
            </Text>
          </Animated.View>
        );
      })}
    </View>
  );
}

function Row({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: "#1A1A1A" }]}>
      <Text style={[styles.rowText, danger && { color: "#FF5A5A" }]}>{label}</Text>
    </Pressable>
  );
}

function Shell({ insets, children }: { insets: { top: number }; children: React.ReactNode }) {
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 6 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowDown01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
      </View>
      {children}
    </View>
  );
}

function Message({ title, detail, action, onDone }: { title: string; detail: string; action?: { label: string; onPress: () => void }; onDone?: () => void }) {
  return (
    <View style={styles.center}>
      <Text accessibilityRole="header" style={styles.messageTitle}>
        {title}
      </Text>
      <Text style={styles.messageDetail}>{detail}</Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} style={({ pressed }) => [styles.white, pressed && { opacity: 0.85 }]}>
          <Text style={styles.whiteText}>{action.label}</Text>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" onPress={onDone ?? (() => router.back())} style={({ pressed }) => [styles.dark, pressed && { opacity: 0.85 }]}>
        <Text style={styles.darkText}>back</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: pin.bg },
  bar: { height: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  leave: { height: 42, paddingHorizontal: 16, borderRadius: 21, justifyContent: "center", backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  leaveText: { color: ORANGE, fontFamily: "TitanOne", fontSize: 15, lineHeight: 19 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  liveTag: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  liveTagText: { color: ORANGE, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  count: { color: pin.muted, fontSize: 13, fontWeight: "600" },
  placeRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, alignSelf: "flex-start" },
  placeText: { color: "#D4D4D4", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  joinForum: { alignSelf: "flex-start", marginTop: 10, height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center", backgroundColor: "#FFFFFF", maxWidth: "100%" },
  joinForumText: { color: "#000000", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  seats: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14, padding: 12, paddingLeft: 16, borderRadius: 20, backgroundColor: SURFACE, borderWidth: 1, borderColor: ORANGE },
  seatsText: { flex: 1, color: pin.text, fontSize: 15, lineHeight: 20, fontWeight: "600" },
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 28, lineHeight: 36, paddingTop: 2, marginTop: 6 },
  section: { color: pin.muted, fontFamily: "TitanOne", fontSize: 15, lineHeight: 19, marginTop: 28, marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  muteBadge: { position: "absolute", bottom: -4, right: -4, width: 24, height: 24, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "#2A2A2A", borderWidth: 2, borderColor: pin.bg },
  handBadge: { position: "absolute", right: -5, top: -5, width: 26, height: 26, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  stageName: { color: pin.text, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  listenerName: { color: "#D4D4D4", fontSize: 13, fontWeight: "600" },
  hostTag: { color: ORANGE, fontFamily: "TitanOne", fontSize: 12, lineHeight: 15, marginTop: -4 },
  handRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 20, backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  handName: { color: pin.text, fontFamily: "TitanOne", fontSize: 15, lineHeight: 19 },
  handHandle: { color: pin.muted, fontSize: 13 },
  invite: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center", backgroundColor: "#FFFFFF" },
  inviteText: { color: "#000000", fontFamily: "TitanOne", fontSize: 13, lineHeight: 17 },
  empty: { color: pin.muted, fontSize: 15, lineHeight: 21 },
  reactions: { position: "absolute", right: 12, width: 120, height: 320 },
  dock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: "#0B0B0B",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: EDGE,
  },
  lastLine: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 4 },
  lastText: { flex: 1, color: "#E5E5E5", fontSize: 15, lineHeight: 20 },
  lastName: { color: pin.text, fontWeight: "800" },
  picker: { flexDirection: "row", justifyContent: "space-between", padding: 8, borderRadius: 24, backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  pickerItem: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  dockRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  primary: { height: 52, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, borderRadius: 26 },
  primaryAsk: { backgroundColor: ORANGE },
  primaryOn: { backgroundColor: "#FFFFFF" },
  primaryMuted: { backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  primaryText: { ...buttonLabel, color: pin.text },
  dockRound: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  details: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  group: { borderRadius: 22, overflow: "hidden", backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  row: { minHeight: 56, justifyContent: "center", paddingHorizontal: 18 },
  rowText: { color: pin.text, fontFamily: "TitanOne", fontSize: 16, lineHeight: 20 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, gap: 12 },
  connecting: { color: pin.muted, fontFamily: "TitanOne", fontSize: 16, lineHeight: 20 },
  messageTitle: { color: pin.text, fontFamily: "TitanOne", fontSize: 28, lineHeight: 35, textAlign: "center" },
  messageDetail: { color: pin.muted, fontSize: 16, lineHeight: 22, textAlign: "center", marginBottom: 8 },
  white: { alignSelf: "stretch", height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  whiteText: { color: "#000000", fontFamily: "TitanOne", fontSize: 17, lineHeight: 22 },
  dark: { alignSelf: "stretch", height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center", backgroundColor: SURFACE, borderWidth: 1, borderColor: EDGE },
  darkText: { color: pin.text, fontFamily: "TitanOne", fontSize: 17, lineHeight: 22 },
});
