import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  HashtagIcon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { GlassSurface } from "@/components/glass-surface";
import { Icon } from "@/components/icon";
import { LiveCount, LiveDot } from "@/components/live-dot";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { ErrorState, SkeletonList } from "@/components/screen-state";
import {
  canModerate,
  sortChannelsByActivity,
  typingLabel,
  useCreateChannel,
  useForum,
  useForumCategories,
  useToggleMembership,
  useUpdateForumImages,
  type Forum,
} from "@/api/forums";
import { formatCount, relativeTime } from "@/lib/format";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";
import { InviteSheet } from "@/components/invite-sheet";
import { PhotoEditButton, usePhotoChange } from "@/components/photo-edit";

const ORANGE = "#EC5800";
const COVER = 180;

/** "Prayer Requests!" → "prayer-requests": channel names read like handles. */
function channelSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 30);
}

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

function NewChannelSheet({
  forumId,
  visible,
  onClose,
}: {
  forumId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const create = useCreateChannel(forumId);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const slug = channelSlug(name);
  const ready = slug.length > 0 && !create.isPending;

  function close() {
    setName("");
    setTopic("");
    onClose();
  }

  return (
    <PinSheet
      visible={visible}
      onClose={close}
      title="New channel"
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create channel"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={() =>
            create.mutate(
              { name: slug, topic: topic.trim() },
              {
                onSuccess: () => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  close();
                },
                onError: (error) => Alert.alert("That channel was not created.", error.message),
              },
            )
          }
          style={[styles.sheetAction, { backgroundColor: ready ? ORANGE : pin.fill }]}
        >
          <Text style={[styles.sheetActionLabel, !ready && { color: pin.muted }]}>Create</Text>
        </Pressable>
      }
    >
      <View style={styles.sheetBody}>
        <View style={styles.field}>
          <Icon icon={HashtagIcon} size={20} color={pin.muted} strokeWidth={1.8} />
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="channel-name"
            placeholderTextColor={pin.muted}
            accessibilityLabel="Channel name"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={30}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            style={styles.fieldInput}
          />
        </View>
        <View style={styles.field}>
          <TextInput
            value={topic}
            onChangeText={setTopic}
            placeholder="What is this channel for? (optional)"
            placeholderTextColor={pin.muted}
            accessibilityLabel="Channel topic"
            maxLength={120}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            style={styles.fieldInput}
          />
        </View>
        {name && slug !== name ? <Text style={styles.meta}>It will appear as #{slug}</Text> : null}
      </View>
    </PinSheet>
  );
}

export default function ForumScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const forum = useForum(id, { live: true });
  const categories = useForumCategories();
  const [creating, setCreating] = useState(false);
  const [inviting, setInviting] = useState(false);
  const images = useUpdateForumImages(id ?? "");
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

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        {/* Cover */}
        <View style={{ height: COVER + insets.top, backgroundColor: f.color, overflow: "hidden" }}>
          {f.coverUrl ? (
            <Image source={{ uri: f.coverUrl }} alt="" contentFit="cover" transition={200} style={StyleSheet.absoluteFill} />
          ) : (
            <View style={styles.coverGlow} />
          )}
          <View style={styles.coverFoot} />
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
          <GlassButton
            icon={UserAdd01Icon}
            label="Invite people"
            onPress={() => setInviting(true)}
          />
        </View>

        {/* Intro */}
        <View style={styles.intro}>
          <View style={styles.avatarWrap}>
            <View style={[styles.avatar, { backgroundColor: f.color }]}>
              {f.avatarUrl ? (
                <Image source={{ uri: f.avatarUrl }} alt="" contentFit="cover" transition={200} style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={styles.avatarLetter}>{f.name.trim().charAt(0).toUpperCase()}</Text>
              )}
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
            <Text accessibilityRole="header" style={styles.section}>
              People in charge
            </Text>
            <View style={styles.group}>
              {f.moderators.map((person) => (
                <Pressable
                  key={person.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${person.displayName}, ${person.role === "owner" ? "Owner" : "Moderator"}`}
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
                  <Text style={styles.role}>{person.role === "owner" ? "Owner" : "Moderator"}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {/* Channels */}
        <Text accessibilityRole="header" style={styles.section}>
          Channels
        </Text>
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
                <Icon icon={HashtagIcon} size={20} color={pin.text} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.rowTitle}>
                  {ch.name}
                </Text>
                {ch.typing.length ? (
                  <Text numberOfLines={1} style={[styles.meta, { color: ORANGE }]}>
                    {typingLabel(ch.typing)}…
                  </Text>
                ) : ch.topic ? (
                  <Text numberOfLines={1} style={styles.meta}>
                    {ch.topic}
                  </Text>
                ) : null}
              </View>
              {ch.activeNow > 0 ? (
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
          {moderates ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New channel"
              onPress={() => setCreating(true)}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
            >
              <View style={[styles.hash, { backgroundColor: "rgba(236,88,0,0.16)" }]}>
                <Icon icon={Add01Icon} size={20} color={ORANGE} strokeWidth={2} />
              </View>
              <Text style={[styles.rowTitle, { color: ORANGE }]}>New channel</Text>
            </Pressable>
          ) : null}
        </View>
        {!f.viewerRole ? (
          <Text style={[styles.meta, styles.note]}>
            Have a look around. Join to add your voice to the conversation.
          </Text>
        ) : null}
      </ScrollView>

      {moderates ? (
        <NewChannelSheet forumId={f.id} visible={creating} onClose={() => setCreating(false)} />
      ) : null}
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
  coverGlow: {
    position: "absolute",
    top: -120,
    right: -80,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  coverFoot: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "50%",
    backgroundColor: "rgba(0,0,0,0.22)",
  },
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
  avatarLetter: { color: "#FFFFFF", fontSize: 34, fontWeight: "700" },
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
    borderRadius: 16,
    borderCurve: "continuous",
  },
  joinLabel: { color: pin.text, fontSize: 16, fontWeight: "600" },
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
    borderRadius: 12,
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
