import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  HashtagIcon,
  Notification01Icon,
  NotificationOff01Icon,
  Settings01Icon,
  UserAdd01Icon,
  LockIcon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useLiveRooms } from "@/api/live";
import { LiveNowCard } from "@/components/room-live";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { GlassSurface } from "@/components/glass-surface";
import { errorText, useToast } from "@/components/toast";
import { Icon } from "@/components/icon";
import { LiveCount, LiveDot } from "@/components/live-dot";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { ErrorState, SkeletonList } from "@/components/screen-state";
import {
  canModerate,
  sortChannelsByActivity,
  typingLabel,
  useForum,
  useForumCategories,
  useMuteForum,
  useToggleMembership,
  useUpdateForumImages,
  type Forum,
} from "@/api/forums";
import { formatCount, relativeTime } from "@/lib/format";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";
import { InviteSheet } from "@/components/invite-sheet";
import { HostRoomSheet } from "@/components/host-room-sheet";
import { ModeratorsSheet } from "@/components/moderators-sheet";
import { PhotoEditButton, usePhotoChange } from "@/components/photo-edit";
import { cardFor } from "@/theme/cards";

const ORANGE = "#EC5800";
const COVER = 180;

function GlassButton({
  icon,
  label,
  onPress,
}: {
  icon: typeof ArrowLeft01Icon;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress}>
      <GlassSurface style={styles.glass}>
        <View style={styles.glassInner}>
          <Icon icon={icon} size={24} color={pin.text} strokeWidth={2} />
        </View>
      </GlassSurface>
    </Pressable>
  );
}

function MembershipButton({ forum }: { forum: Forum }) {
  const toggle = useToggleMembership();
  if (forum.viewerRole === "owner") {
    return (
      <View style={[styles.join, { backgroundColor: pin.fill }]}>
        <Text style={styles.joinLabel}>You lead this</Text>
      </View>
    );
  }
  const joined = Boolean(forum.viewerRole);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={joined ? "Joined. Tap to leave" : `Join ${forum.name}`}
      disabled={toggle.isPending}
      onPress={() => {
        if (!joined) {
          Haptics.selectionAsync();
          toggle.mutate({ forumId: forum.id, join: true });
          return;
        }
        Alert.alert(`Leave ${forum.name}?`, "You can join again any time.", [
          { text: "Stay", style: "cancel" },
          {
            text: "Leave",
            style: "destructive",
            onPress: () => toggle.mutate({ forumId: forum.id, join: false }),
          },
        ]);
      }}
      style={({ pressed }) => [
        styles.join,
        { backgroundColor: joined ? pin.fill : ORANGE },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text style={styles.joinLabel}>{joined ? "Joined" : "Join"}</Text>
    </Pressable>
  );
}

export default function ForumScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const forum = useForum(id, { live: true });
  // Lives happening in this foroom's rooms right now.
  const lives = useLiveRooms(id);
  const liveIn = new Map((lives.data ?? []).filter((l) => l.channel).map((l) => [l.channel!.id, l]));
  const categories = useForumCategories();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(false);
  const [inviting, setInviting] = useState(false);
  const images = useUpdateForumImages(id ?? "");
  const mute = useMuteForum(id ?? "");
  const cover = usePhotoChange("cover", Boolean(forum.data?.coverUrl), (coverUrl) => images.mutateAsync({ coverUrl }));
  const avatar = usePhotoChange("avatar", Boolean(forum.data?.avatarUrl), (avatarUrl) => images.mutateAsync({ avatarUrl }));

  if (forum.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader />
        <SkeletonList rows={4} />
      </View>
    );
  }
  const f = forum.data;
  if (forum.error || !f) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader />
        <ErrorState error={forum.error} onRetry={forum.refetch} title="That forum is not here." />
      </View>
    );
  }

  const category = categories.data?.find((c) => c.id === f.categoryId);
  const moderates = canModerate(f);
  // Moderators always can; members too when the foroom lets them.
  const canOpenRooms = moderates || (f.settings?.openRooms === "members" && Boolean(f.viewerRole));

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        {/* Cover */}
        {/* The forum's cover, or the Forooms gradient. No shade over it. */}
        <View style={{ height: COVER + insets.top, backgroundColor: "#111", overflow: "hidden" }}>
          <Image source={f.coverUrl ? { uri: f.coverUrl } : cardFor({ id: f.id }).image} alt="" contentFit="cover" transition={200} style={StyleSheet.absoluteFill} />
          {moderates ? (
            <PhotoEditButton
              label={f.coverUrl ? "Change cover photo" : "Add cover photo"}
              busy={cover.busy}
              onPress={cover.open}
              style={{ right: 14, bottom: 14 }}
            />
          ) : null}
        </View>
        <View style={[styles.overlay, { top: insets.top + 12 }]}>
          <GlassButton icon={ArrowLeft01Icon} label="Go back" onPress={() => goBack()} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {moderates ? (
              <GlassButton
                icon={Settings01Icon}
                label="Foroom settings"
                onPress={() => router.push({ pathname: "/forum/[id]/settings", params: { id: f.id } })}
              />
            ) : null}
            {f.viewerRole ? (
              <GlassButton
                icon={f.viewerMuted ? NotificationOff01Icon : Notification01Icon}
                label={f.viewerMuted ? "Muted. Tap to unmute this foroom" : "Mute this foroom"}
                onPress={() => {
                  const muted = !f.viewerMuted;
                  Haptics.selectionAsync().catch(() => undefined);
                  mute.mutate(muted, {
                    onSuccess: () =>
                      toast({
                        title: muted ? "Foroom muted" : "Foroom unmuted",
                        detail: muted ? "You stay in it, but won't hear from it." : undefined,
                        tone: "success",
                      }),
                    onError: (e) => toast({ title: "Couldn't change that", detail: errorText(e), tone: "error" }),
                  });
                }}
              />
            ) : null}
            <GlassButton
              icon={UserAdd01Icon}
              label="Invite people"
              onPress={() => setInviting(true)}
            />
          </View>
        </View>

        {/* Intro */}
        <View style={styles.intro}>
          <View style={styles.avatarWrap}>
            <View style={styles.avatar}>
              <Image source={f.avatarUrl ? { uri: f.avatarUrl } : cardFor({ id: f.name }).image} alt="" contentFit="cover" transition={200} style={StyleSheet.absoluteFill} />
              {f.avatarUrl ? null : <Text style={styles.avatarLetter}>{f.name.trim().charAt(0).toLowerCase()}</Text>}
            </View>
            {moderates ? (
              <PhotoEditButton
                label={f.avatarUrl ? "Change profile photo" : "Add profile photo"}
                busy={avatar.busy}
                onPress={avatar.open}
                style={{ right: -6, bottom: -6 }}
              />
            ) : null}
          </View>
          {category ? <Text style={styles.category}>{category.name}</Text> : null}
          <Text accessibilityRole="header" style={styles.name}>
            {f.name}
          </Text>
          {f.description ? <Text style={styles.description}>{f.description}</Text> : null}
          <View style={styles.metaRow}>
            <Text style={styles.meta}>
              {formatCount(f.memberCount)} {f.memberCount === 1 ? "member" : "members"}
            </Text>
            <LiveCount count={f.activeNow} />
          </View>
          <View style={{ marginTop: 10 }}>
            <MembershipButton forum={f} />
          </View>
        </View>

        {/* People in charge */}
        {f.moderators.length ? (
          <>
            <View style={styles.roomsHead}>
              <Text accessibilityRole="header" style={[styles.section, { paddingHorizontal: 0, marginTop: 0 }]}>
                People in charge
              </Text>
              {f.viewerRole === "owner" ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Manage moderators" hitSlop={8} onPress={() => setManaging(true)}>
                  <Text style={styles.manage}>manage</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.group}>
              {f.moderators.map((person) => (
                <Pressable
                  key={person.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${person.displayName}, ${person.role === "owner" ? "Super moderator" : "Moderator"}`}
                  onPress={() =>
                    router.push({ pathname: "/member/[id]", params: { id: person.id } })
                  }
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
                >
                  <PinAvatar
                    name={person.displayName}
                    color={person.avatarColor}
                    url={person.avatarUrl}
                    size={40}
                  />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={styles.rowTitle}>
                      {person.displayName}
                    </Text>
                    <Text numberOfLines={1} style={styles.meta}>
                      @{person.handle}
                    </Text>
                  </View>
                  <Text style={styles.role}>{person.role === "owner" ? "Super moderator" : "Moderator"}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {lives.data?.length ? (
          <>
            <Text accessibilityRole="header" style={[styles.section, styles.liveHead]}>
              live now
            </Text>
            <View style={{ gap: 10, paddingHorizontal: 16 }}>
              {lives.data.map((l) => (
                <LiveNowCard key={l.id} room={l} />
              ))}
            </View>
          </>
        ) : null}

        {/* Rooms */}
        <View style={styles.roomsHead}>
          <Text accessibilityRole="header" style={[styles.section, { paddingHorizontal: 0, marginTop: 0 }]}>
            Rooms
          </Text>
          {canOpenRooms ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Host a room"
              onPress={() => setCreating(true)}
              style={({ pressed }) => [styles.hostButton, pressed && { opacity: 0.85 }]}
            >
              <Icon icon={Add01Icon} size={16} color="#FFFFFF" strokeWidth={2.2} />
              <Text style={styles.hostText}>host a room</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.group}>
          {sortChannelsByActivity(f.channels).map((ch) => (
            <Pressable
              key={ch.id}
              accessibilityRole="button"
              accessibilityLabel={`Channel ${ch.name}${ch.topic ? `, ${ch.topic}` : ""}${
                ch.activeNow > 0 ? `, ${formatCount(ch.activeNow)} talking now` : ""
              }${ch.typing.length ? `, ${typingLabel(ch.typing)}` : ""}`}
              onPress={() =>
                router.push({
                  pathname: "/forum/[id]/channel/[channelId]",
                  params: { id: f.id, channelId: ch.id },
                })
              }
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
            >
              <View style={styles.hash}>
                <Icon icon={ch.access === "members" ? LockIcon : HashtagIcon} size={20} color={pin.text} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.rowTitle}>
                  {ch.name}
                </Text>
                {ch.typing.length ? (
                  <Text numberOfLines={1} style={[styles.meta, { color: ORANGE }]}>
                    {typingLabel(ch.typing)}…
                  </Text>
                ) : ch.pinned?.text || ch.topic ? (
                  <Text numberOfLines={1} style={styles.meta}>
                    {ch.pinned?.text ? `📌 ${ch.pinned.text}` : ch.topic}
                  </Text>
                ) : null}
              </View>
              {liveIn.has(ch.id) ? (
                <View style={styles.roomLivePill}>
                  <View style={styles.roomLiveDot} />
                  <Text style={styles.roomLiveText}>live</Text>
                </View>
              ) : ch.activeNow > 0 ? (
                <View style={styles.channelLive}>
                  <LiveDot size={6} />
                  <Text style={styles.channelLiveText}>
                    {formatCount(ch.activeNow)} talking now
                  </Text>
                </View>
              ) : ch.lastMessageAt ? (
                <Text style={styles.meta}>{relativeTime(ch.lastMessageAt)}</Text>
              ) : null}
              <Icon icon={ArrowRight01Icon} size={18} color={pin.muted} strokeWidth={2} />
            </Pressable>
          ))}
        </View>
        {!f.viewerRole ? (
          <Text style={[styles.meta, styles.note]}>
            Have a look around. Join to add your voice to the conversation.
          </Text>
        ) : null}
      </ScrollView>

      {canOpenRooms ? <HostRoomSheet forumId={f.id} visible={creating} onClose={() => setCreating(false)} /> : null}
      {moderates ? <ModeratorsSheet forumId={f.id} visible={managing} onClose={() => setManaging(false)} /> : null}
      <InviteSheet
        forumId={f.id}
        forumName={f.name}
        visible={inviting}
        onClose={() => setInviting(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  liveHead: { paddingHorizontal: 16, marginTop: 24, marginBottom: 12, color: "#EC5800" },
  roomLivePill: { flexDirection: "row", alignItems: "center", gap: 5, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: "rgba(236,88,0,0.16)" },
  roomLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#EC5800" },
  roomLiveText: { color: "#EC5800", fontFamily: "TitanOne", fontSize: 12, lineHeight: 15 },
  roomsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, marginTop: 24, marginBottom: 12 },
  hostButton: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: ORANGE },
  manage: { color: ORANGE, fontSize: 15, fontWeight: "700" },
  hostText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  overlay: {
    position: "absolute",
    left: 8,
    right: 8,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  glass: { width: 48, height: 48, borderRadius: 16 },
  glassInner: { flex: 1, alignItems: "center", justifyContent: "center" },
  intro: { paddingHorizontal: 16, paddingTop: 0, gap: 6 },
  // The profile photo overlaps the bottom of the cover.
  avatarWrap: { width: 84, height: 84, marginTop: -42, marginBottom: 8 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 24,
    borderCurve: "continuous",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: pin.bg,
  },
  avatarLetter: { color: "#FFFFFF", fontSize: 40, fontFamily: "TitanOne", textShadowColor: "rgba(0,0,0,0.35)", textShadowRadius: 6 },
  category: { color: pin.muted, fontSize: 13, fontWeight: "500" },
  name: { color: pin.text, fontSize: 28, fontWeight: "600", lineHeight: 34 },
  description: { color: pin.text, fontSize: 16, lineHeight: 23, opacity: 0.9 },
  meta: { color: pin.muted, fontSize: 13 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 4,
  },
  channelLive: { flexDirection: "row", alignItems: "center", gap: 6 },
  channelLiveText: { color: pin.text, fontSize: 12, fontWeight: "500" },
  note: { paddingHorizontal: 16, paddingTop: 12 },
  join: {
    alignSelf: "flex-start",
    minHeight: 44,
    paddingHorizontal: 22,
    justifyContent: "center",
    borderRadius: 999,
    borderCurve: "continuous",
  },
  joinLabel: { color: pin.text, fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
  section: {
    color: pin.text,
    fontSize: 18,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 12,
  },
  group: {
    marginHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowTitle: { color: pin.text, fontSize: 16, fontWeight: "500" },
  role: { color: pin.muted, fontSize: 13, fontWeight: "500" },
  hash: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  sheetAction: {
    paddingHorizontal: 14,
    height: 36,
    justifyContent: "center",
    borderRadius: 999,
    borderCurve: "continuous",
  },
  sheetActionLabel: { color: pin.text, fontSize: 15, fontWeight: "600" },
  sheetBody: { paddingHorizontal: 16, gap: 12 },
  field: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  fieldInput: {
    flex: 1,
    color: pin.text,
    fontSize: 16,
    fontFamily: "GoogleSansFlex",
    paddingVertical: 12,
  },
});
