import {
  ArrowLeft01Icon,
  Cancel01Icon,
  Comment01Icon,
  Image01Icon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
} from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { CreatorBadge } from "@/components/creator-badge";
import { FollowButton } from "@/components/creators-rail";
import { GlassSurface } from "@/components/glass-surface";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { REACTION_ICON } from "@/components/reaction-bar";
import { EmptyState, ErrorState, Skeleton, SkeletonList } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import {
  CHANNEL_KIND_LABEL,
  canPost,
  flattenComments,
  flattenUpdates,
  useAddUpdateComment,
  useChannel,
  useChannelUpdates,
  usePostUpdate,
  useReactToUpdate,
  useToggleChannelFollow,
  useUpdateChannelImages,
  useUpdateComments,
  type BroadcastChannel,
  type ChannelSummary,
  type ChannelUpdate,
} from "@/api/channels";
import { PhotoEditButton, usePhotoChange } from "@/components/photo-edit";
import { REACTION_LABEL, REACTION_TYPES } from "@/api/reactions";
import type { ApiMedia, ReactionType } from "@/api/types";
import { formatCount, relativeTime } from "@/lib/format";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const COVER = 190;

/* ---------------------------------------------------------- count up ---- */

/**
 * A number that counts up to its value on first show, then eases between
 * values when it changes (a follow ticks it by one). Reduce Motion jumps.
 */
export function CountUp({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  const from = useRef(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      from.current = value;
      return;
    }
    const start = from.current;
    const delta = value - start;
    if (!delta) return;
    const duration = Math.abs(delta) > 1 ? 900 : 260;
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - began) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(start + delta * eased);
      setShown(next);
      from.current = next;
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);

  return (
    <Text accessibilityLabel={String(value)} style={[{ fontVariant: ["tabular-nums"] }, style]}>
      {(reduced ? value : shown).toLocaleString()}
    </Text>
  );
}

/* -------------------------------------------------------- shared parts ---- */

export function ChannelAvatar({
  channel,
  size = 40,
}: {
  channel: Pick<ChannelSummary, "name" | "color" | "avatarUrl">;
  size?: number;
}) {
  const radius = size * 0.32;
  if (channel.avatarUrl) {
    return (
      <Image
        source={{ uri: channel.avatarUrl }}
        alt=""
        contentFit="cover"
        style={{ width: size, height: size, borderRadius: radius }}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        borderCurve: "continuous",
        backgroundColor: channel.color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text maxFontSizeMultiplier={1} style={{ color: "#fff", fontSize: size * 0.44, fontWeight: "600" }}>
        {channel.name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

function ReactionPill({ update, type }: { update: ChannelUpdate; type: ReactionType }) {
  const react = useReactToUpdate();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const mine = update.viewerReaction === type;
  const count = update.reactions[type] ?? 0;
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${REACTION_LABEL[type]}${count ? `, ${count}` : ""}`}
      accessibilityState={{ selected: mine }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        if (!reduced && !mine) {
          scale.set(
            withSequence(withTiming(0.95, { duration: 80 }), withSpring(1, { damping: 26, stiffness: 320 })),
          );
        }
        react.mutate({ update, type: mine ? null : type });
      }}
    >
      <Animated.View style={[styles.reaction, mine && styles.reactionOn, style]}>
        <Icon icon={REACTION_ICON[type]} size={18} color={mine ? ORANGE : pin.text} strokeWidth={1.8} />
        {count ? (
          <Text maxFontSizeMultiplier={1.3} style={[styles.reactionCount, mine && { color: ORANGE }]}>
            {formatCount(count)}
          </Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

function aspect(media: ApiMedia) {
  if (!media.width || !media.height) return 1.1;
  return Math.min(1.35, Math.max(0.6, media.height / media.width));
}

/**
 * One broadcast update: who sent it, the words, media big and forward, and
 * reactions + comments. `showChannel` names the channel (the Following stream).
 */
export function UpdateCard({
  update,
  channel,
  showChannel,
  onComments,
  index = 0,
}: {
  update: ChannelUpdate;
  channel?: ChannelSummary;
  showChannel?: boolean;
  onComments: (update: ChannelUpdate) => void;
  index?: number;
}) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const source = update.channel ?? channel;
  const media = update.media.filter((m) => m.kind === "photo" || (m.kind === "video" && m.posterUrl));
  const mediaWidth = width - 32;

  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(380).delay(Math.min(index, 4) * 70)}
      style={styles.update}
    >
      <View style={styles.updateHead}>
        {showChannel && source ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${source.name}`}
            onPress={() => router.push({ pathname: "/channel/[id]", params: { id: source.id } })}
            style={styles.updateWho}
          >
            <ChannelAvatar channel={source} size={36} />
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text numberOfLines={1} style={styles.updateName}>
                  {source.name}
                </Text>
                {source.verified ? <CreatorBadge size={14} shimmer={false} /> : null}
              </View>
              <Text style={styles.meta}>{relativeTime(update.createdAt)}</Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.updateWho}>
            {update.author ? (
              <PinAvatar
                name={update.author.displayName}
                color={update.author.avatarColor}
                url={update.author.avatarUrl}
                size={28}
              />
            ) : null}
            <Text style={styles.meta}>
              {update.author ? `${update.author.displayName} · ` : ""}
              {relativeTime(update.createdAt)}
            </Text>
          </View>
        )}
      </View>

      {update.body ? <Text style={styles.updateBody}>{update.body}</Text> : null}

      {media[0] ? (
        <Image
          source={{ uri: media[0].kind === "video" ? (media[0].posterUrl ?? undefined) : media[0].url }}
          alt={media[0].alt || ""}
          contentFit="cover"
          transition={200}
          style={[styles.updateMedia, { width: mediaWidth, height: mediaWidth * aspect(media[0]) }]}
        />
      ) : null}

      <View style={styles.updateActions}>
        {REACTION_TYPES.map((type) => (
          <ReactionPill key={type} update={update} type={type} />
        ))}
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Comments, ${update.commentCount}`}
          onPress={() => onComments(update)}
          style={styles.reaction}
        >
          <Icon icon={Comment01Icon} size={18} color={pin.text} strokeWidth={1.8} />
          {update.commentCount ? (
            <Text style={styles.reactionCount}>{formatCount(update.commentCount)}</Text>
          ) : null}
        </Pressable>
      </View>
    </Animated.View>
  );
}

/** Comments under one update, in a sheet. */
export function UpdateCommentsSheet({
  update,
  visible,
  onClose,
}: {
  update: ChannelUpdate | null;
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const comments = useUpdateComments(visible ? update?.channelId : undefined, update?.id);
  const add = useAddUpdateComment(update?.channelId ?? "", update?.id ?? "");
  const [draft, setDraft] = useState("");
  const rows = flattenComments(comments.data);

  function send() {
    const body = draft.trim();
    if (!body || add.isPending || !update) return;
    setDraft("");
    add.mutate(body, {
      onError: (error) => {
        setDraft(body);
        toast({ title: "Comment not sent", detail: errorText(error), tone: "error" });
      },
    });
  }

  return (
    <PinSheet visible={visible} onClose={onClose} title="Comments" heightRatio={0.75} grabber divider>
      <FlatList
        data={rows}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 16, gap: 18, flexGrow: 1 }}
        ListEmptyComponent={
          comments.isPending ? (
            <ActivityIndicator color={pin.muted} style={{ marginTop: 24 }} />
          ) : (
            <Text style={[styles.meta, { textAlign: "center", marginTop: 24, fontSize: 15 }]}>
              No comments yet. Say something kind.
            </Text>
          )
        }
        renderItem={({ item }) => (
          <View style={styles.comment}>
            <PinAvatar
              name={item.author.displayName}
              color={item.author.avatarColor}
              url={item.author.avatarUrl}
              size={34}
            />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.meta}>
                <Text style={styles.commentName}>{item.author.displayName}</Text>
                {"  "}
                {relativeTime(item.createdAt)}
              </Text>
              <Text style={styles.commentBody}>{item.body}</Text>
            </View>
          </View>
        )}
      />
      <View style={styles.commentInputRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Add a comment"
          placeholderTextColor={pin.muted}
          accessibilityLabel="Comment"
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          multiline
          maxLength={500}
          style={styles.commentInput}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send comment"
          accessibilityState={{ disabled: !draft.trim() }}
          disabled={!draft.trim() || add.isPending}
          onPress={send}
          style={[styles.send, !draft.trim() && { opacity: 0.4 }]}
        >
          <Icon icon={SentIcon} size={20} color="#FFFFFF" strokeWidth={1.8} />
        </Pressable>
      </View>
    </PinSheet>
  );
}

/* ------------------------------------------------------------ composer ---- */

function Composer({ channel }: { channel: BroadcastChannel }) {
  const toast = useToast();
  const post = usePostUpdate(channel.id);
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const ready = Boolean(body.trim() || photo) && !post.isPending;

  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (!result.canceled && result.assets[0]) setPhoto(result.assets[0]);
  }

  function send() {
    if (!ready) return;
    post.mutate(
      {
        body: body.trim(),
        media: photo
          ? [
              {
                kind: "photo",
                url: photo.uri,
                posterUrl: null,
                width: photo.width,
                height: photo.height,
                durationMs: null,
                alt: "",
              },
            ]
          : [],
      },
      {
        onSuccess: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          setBody("");
          setPhoto(null);
          toast({
            title: "Update sent",
            detail: `${formatCount(channel.followerCount)} followers will see it.`,
            tone: "success",
          });
        },
        onError: (error) => toast({ title: "Not sent", detail: errorText(error), tone: "error" }),
      },
    );
  }

  return (
    <View style={styles.composer}>
      <TextInput
        value={body}
        onChangeText={setBody}
        placeholder={`Share an update with ${formatCount(channel.followerCount)} followers`}
        placeholderTextColor={pin.muted}
        accessibilityLabel="New update"
        multiline
        maxLength={1000}
        keyboardAppearance="dark"
        selectionColor={ORANGE}
        style={styles.composerInput}
      />
      {photo ? (
        <View>
          <Image source={{ uri: photo.uri }} alt="" contentFit="cover" style={styles.composerPhoto} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
            hitSlop={8}
            onPress={() => setPhoto(null)}
            style={styles.composerRemove}
          >
            <Icon icon={Cancel01Icon} size={16} color="#FFFFFF" strokeWidth={2} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.composerBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" hitSlop={8} onPress={pick}>
          <Icon icon={Image01Icon} size={24} color={pin.text} strokeWidth={1.7} />
        </Pressable>
        <Text style={[styles.meta, { flex: 1 }]}>Only your team can post here</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send update"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={send}
          style={[styles.composerSend, !ready && { backgroundColor: pin.fill }]}
        >
          <Text style={[styles.composerSendText, !ready && { color: pin.muted }]}>
            {post.isPending ? "Sending" : "Send"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/* -------------------------------------------------------------- screen ---- */

export default function ChannelScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const channel = useChannel(id);
  const updates = useChannelUpdates(id);
  const follow = useToggleChannelFollow();
  const [commentsFor, setCommentsFor] = useState<ChannelUpdate | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const images = useUpdateChannelImages(id ?? "");
  const cover = usePhotoChange("cover", Boolean(channel.data?.coverUrl), (coverUrl) => images.mutateAsync({ coverUrl }));
  const avatar = usePhotoChange("avatar", Boolean(channel.data?.avatarUrl), (avatarUrl) => images.mutateAsync({ avatarUrl }));

  const c = channel.data;
  const list = flattenUpdates(updates.data);
  // The sheet reads the live copy so its count follows new comments.
  const openUpdate = commentsFor ? (list.find((u) => u.id === commentsFor.id) ?? commentsFor) : null;

  const back = (
    <View style={[styles.back, { top: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={6} onPress={() => goBack()}>
        <GlassSurface style={styles.glass}>
          <View style={styles.glassInner}>
            <Icon icon={ArrowLeft01Icon} size={24} color={pin.text} strokeWidth={2} />
          </View>
        </GlassSurface>
      </Pressable>
    </View>
  );

  if (channel.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <Skeleton height={COVER + insets.top} radius={0} />
        <View style={{ padding: 16, gap: 10 }}>
          <Skeleton width={200} height={22} />
          <Skeleton width={140} height={14} />
        </View>
        <SkeletonList rows={3} />
        {back}
      </View>
    );
  }
  if (!c) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg, paddingTop: insets.top + 64 }}>
        <ErrorState error={channel.error} onRetry={channel.refetch} title="That channel isn't available." />
        {back}
      </View>
    );
  }

  const team = [c.owner, ...c.admins];
  const mayPost = canPost(c, user?.id);

  function toggleFollow() {
    if (!c) return;
    follow.mutate(
      { channelId: c.id, on: !c.viewerFollowing },
      {
        onError: (error) =>
          toast({ title: "Could not update follow", detail: errorText(error), tone: "error" }),
      },
    );
  }

  const header = (
    <View>
      <View style={{ height: COVER + insets.top, backgroundColor: c.color }}>
        {c.coverUrl ? (
          <Image source={{ uri: c.coverUrl }} alt="" contentFit="cover" transition={200} style={StyleSheet.absoluteFill} />
        ) : (
          <View style={styles.glow} />
        )}
        <View style={styles.coverShade} pointerEvents="none" />
        {mayPost ? (
          <PhotoEditButton
            label={c.coverUrl ? "Change cover photo" : "Add cover photo"}
            busy={cover.busy}
            onPress={cover.open}
            style={{ right: 14, bottom: 14 }}
          />
        ) : null}
      </View>

      <View style={styles.identity}>
        <View style={styles.avatarRing}>
          <ChannelAvatar channel={c} size={84} />
          {mayPost ? (
            <PhotoEditButton
              label={c.avatarUrl ? "Change profile photo" : "Add profile photo"}
              busy={avatar.busy}
              onPress={avatar.open}
              style={{ right: -4, bottom: -4 }}
            />
          ) : null}
        </View>
        <View style={styles.nameRow}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.name}>
            {c.name}
          </Text>
          {c.verified ? <CreatorBadge size={20} label="Verified channel" /> : null}
        </View>
        <Text style={styles.meta}>
          @{c.handle} · {CHANNEL_KIND_LABEL[c.kind]} channel
        </Text>
        {c.description ? <Text style={styles.description}>{c.description}</Text> : null}

        <View style={styles.followers}>
          <CountUp value={c.followerCount} style={styles.followerCount} />
          <Text style={styles.followerLabel}>{c.followerCount === 1 ? "follower" : "followers"}</Text>
        </View>

        <View style={styles.actions}>
          {mayPost ? (
            <View style={styles.teamBadge}>
              <Text style={styles.teamBadgeText}>
                {c.owner.id === user?.id ? "You run this channel" : "You're on the team"}
              </Text>
            </View>
          ) : (
            <FollowButton following={c.viewerFollowing} name={c.name} onPress={toggleFollow} />
          )}
          {c.owner.id === user?.id ? (
            // Anyone may run up to three channels (server/src/modules/channels/routes.ts);
            // the server says so if this would be a fourth.
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start another channel"
              onPress={() => router.push("/channel/new")}
              style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.secondaryText}>New channel</Text>
            </Pressable>
          ) : null}
          {c.creatorId ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View creator profile"
              onPress={() => router.push({ pathname: "/member/[id]", params: { id: c.creatorId! } })}
              style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.secondaryText}>Portfolio</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.team}>
          <View style={{ flexDirection: "row" }}>
            {team.slice(0, 4).map((person, i) => (
              <View key={person.id} style={[styles.stacked, i > 0 && { marginLeft: -8 }]}>
                <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={24} />
              </View>
            ))}
          </View>
          <Text numberOfLines={1} style={[styles.meta, { flex: 1 }]}>
            Run by {team[0].displayName}
            {team.length > 1 ? ` and ${team.length - 1} more` : ""}
          </Text>
        </View>
      </View>

      {mayPost ? <Composer channel={c} /> : null}

      <Text accessibilityRole="header" style={styles.section}>
        Updates
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <FlatList
        data={list}
        keyExtractor={(u) => u.id}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => (
          <UpdateCard
            update={item}
            channel={c}
            index={index}
            onComments={(u) => {
              setCommentsFor(u);
              setCommentsOpen(true);
            }}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={
          updates.isPending ? (
            <SkeletonList rows={2} />
          ) : (
            <EmptyState
              title={mayPost ? "Send your first update" : "Nothing here yet"}
              detail={
                mayPost
                  ? "Followers see every update in their Channels tab."
                  : "Follow to see updates in your Channels tab as soon as they land."
              }
            />
          )
        }
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      />
      {back}
      <UpdateCommentsSheet
        update={openUpdate}
        visible={commentsOpen}
        onClose={() => setCommentsOpen(false)}
      />
    </View>
  );
}

/** Horizontal list helper for other screens: a row of channel avatars. */
export function ChannelAvatarRow({ channels }: { channels: BroadcastChannel[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.avatarRow}>
      {channels.map((ch) => (
        <Pressable
          key={ch.id}
          accessibilityRole="button"
          accessibilityLabel={`Open ${ch.name}`}
          onPress={() => router.push({ pathname: "/channel/[id]", params: { id: ch.id } })}
          style={styles.avatarItem}
        >
          <View style={styles.avatarItemRing}>
            <ChannelAvatar channel={ch} size={56} />
          </View>
          <Text numberOfLines={1} style={styles.avatarItemName}>
            {ch.name.split(" ")[0]}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  back: { position: "absolute", left: 12 },
  glass: { width: 44, height: 44, borderRadius: 15 },
  glassInner: { flex: 1, alignItems: "center", justifyContent: "center" },
  glow: {
    position: "absolute",
    top: -80,
    right: -60,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  coverShade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    experimental_backgroundImage: "linear-gradient(to bottom, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.6) 100%)",
  },
  identity: { paddingHorizontal: 16, marginTop: -46, gap: 6 },
  avatarRing: {
    alignSelf: "flex-start",
    padding: 4,
    borderRadius: 32,
    borderCurve: "continuous",
    backgroundColor: pin.bg,
    marginBottom: 6,
  },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flexShrink: 1, color: pin.text, fontSize: 26, fontWeight: "600", letterSpacing: -0.5 },
  meta: { color: pin.muted, fontSize: 13 },
  description: { color: pin.text, fontSize: 15, lineHeight: 21, marginTop: 4 },
  followers: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 8 },
  followerCount: { color: pin.text, fontSize: 20, fontWeight: "600" },
  followerLabel: { color: pin.muted, fontSize: 15 },
  actions: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 },
  teamBadge: {
    height: 44,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "rgba(236,88,0,0.16)",
  },
  teamBadgeText: { color: ORANGE, fontSize: 15, fontWeight: "600" },
  secondary: {
    height: 44,
    paddingHorizontal: 18,
    justifyContent: "center",
    borderRadius: 999,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  secondaryText: { color: pin.text, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  team: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  stacked: { borderRadius: 14, borderWidth: 2, borderColor: pin.bg },
  section: {
    color: pin.text,
    fontSize: 17,
    fontWeight: "500",
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 12,
  },
  update: {
    marginHorizontal: 16,
    padding: 14,
    gap: 12,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
    overflow: "hidden",
  },
  updateHead: { flexDirection: "row", alignItems: "center" },
  updateWho: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  updateName: { flexShrink: 1, color: pin.text, fontSize: 15, fontWeight: "600" },
  updateBody: { color: pin.text, fontSize: 16, lineHeight: 23 },
  updateMedia: {
    marginHorizontal: -14,
    backgroundColor: "#000000",
  },
  updateActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  reaction: {
    height: 36,
    minWidth: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: pin.fill,
  },
  reactionOn: { backgroundColor: "rgba(236,88,0,0.18)" },
  reactionCount: { color: pin.text, fontSize: 13, fontWeight: "600" },
  comment: { flexDirection: "row", gap: 12 },
  commentName: { color: pin.text, fontSize: 14, fontWeight: "600" },
  commentBody: { color: pin.text, fontSize: 15, lineHeight: 21 },
  commentInputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#262626",
  },
  commentInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderRadius: 22,
    backgroundColor: pin.fill,
    color: pin.text,
    fontSize: 16,
    fontFamily: "GoogleSansFlex",
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ORANGE,
  },
  composer: {
    marginHorizontal: 16,
    marginTop: 22,
    padding: 14,
    gap: 12,
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: pin.card,
    borderWidth: 1,
    borderColor: "rgba(236,88,0,0.3)",
  },
  composerInput: {
    minHeight: 64,
    maxHeight: 200,
    color: pin.text,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: "GoogleSansFlex",
    textAlignVertical: "top",
    padding: 0,
  },
  composerPhoto: { width: "100%", height: 180, borderRadius: 16 },
  composerRemove: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  composerBar: { flexDirection: "row", alignItems: "center", gap: 12 },
  composerSend: {
    height: 36,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  composerSendText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  avatarRow: { gap: 14, paddingHorizontal: 16 },
  avatarItem: { width: 64, alignItems: "center", gap: 6 },
  avatarItemRing: {
    padding: 2,
    borderRadius: 22,
    borderCurve: "continuous",
    borderWidth: 2,
    borderColor: ORANGE,
  },
  avatarItemName: { color: pin.text, fontSize: 12 },
});
