import { trackPost } from "@/api/events";
import {
  Bookmark02Icon,
  Comment01Icon,
  CommentRemove01Icon,
  Edit02Icon,
  Delete02Icon,
  FavouriteIcon,
  Flag02Icon,
  PencilEdit02Icon,
  Radio01Icon,
  Image01Icon,
  Message01Icon,
  MoreHorizontalIcon,
  Link01Icon,
  SentIcon,
  SparklesIcon,
  TelegramIcon,
  UserAdd01Icon,
  UserCheck01Icon,
  EyeClosedIcon,
  WhatsappIcon,
  InstagramIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import * as Haptics from "expo-haptics";
import { useState, type ComponentProps, type ReactNode } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { LikeHeart } from "@/components/like-heart";
import { PinSheet } from "@/components/pin-sheet";
import { ReportSheet } from "@/components/report-sheet";
import { ShareCardSurface, postUrl, useShareCard } from "@/components/share-card";
import { toShareablePost } from "@/components/shareable-post-card";
import { errorText, useToast } from "@/components/toast";
import { useDeletePost, useEditPost, useToggleLike, useToggleSave } from "@/api/posts";
import { useProfile, useToggleFollow } from "@/api/users";
import { sendFeedback } from "@/api/feedback";
import type { ApiAuthor, ApiPost } from "@/api/types";
import { Clipboard } from "@/lib/optional-native";
import { pin } from "@/theme/pin";
import { CardBackdrop } from "@/components/card-backdrop";
import { UnionCircleIcon } from "@/components/custom-icons";
import { StartCircleSheet } from "@/components/start-circle-sheet";
import { GoLiveSheet } from "@/components/go-live-sheet";
import { useAuth } from "@/auth/auth-context";
import { StartForoomSheet } from "@/components/start-foroom-sheet";
import { cardFor } from "@/theme/cards";
import { field, fieldMultiline } from "@/theme/field";
import { BUTTON_HEIGHT, buttonLabel, hint } from "@/theme/type";
import { goBack } from "@/lib/navigation";


type IconType = ComponentProps<typeof Icon>["icon"];

/* ----------------------------------------------------------- shared ---- */

function BigButton({
  icon,
  label,
  filled,
  onPress,
  leading,
}: {
  icon: IconType;
  label: string;
  filled?: boolean;
  onPress: () => void;
  /** Replaces the icon, e.g. the animated like heart. */
  leading?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.bigButton, pressed && { opacity: 0.75 }]}
    >
      {leading ?? <Icon icon={icon} size={20} color={pin.text} strokeWidth={1.7} filled={filled} />}
      <Text style={styles.bigLabel}>{label}</Text>
    </Pressable>
  );
}

const DANGER = "#FF6B6B";

function Row({ icon, label, onPress, danger }: { icon: IconType; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Icon icon={icon} size={22} color={danger ? DANGER : pin.text} strokeWidth={1.6} />
      <Text style={[styles.rowLabel, danger && { color: DANGER }]}>{label}</Text>
    </Pressable>
  );
}

/** The small card that floats over the sheet's top edge. */
function Preview({ post }: { post: ApiPost }) {
  const photo = post.media.find((m) => m.kind === "photo" || m.posterUrl);
  const color = cardFor(post);
  if (photo) {
    return (
      <Image
        source={{ uri: photo.kind === "photo" ? photo.url : (photo.posterUrl ?? undefined) }}
        alt=""
        contentFit="cover"
        style={styles.preview}
      />
    );
  }
  return (
    <View style={[styles.preview, { backgroundColor: color.bg, padding: 12, overflow: "hidden" }]}>
      <CardBackdrop card={color} />
      <Text
        numberOfLines={7}
        style={{ color: color.fg, fontSize: 11, lineHeight: 15, fontWeight: "700" }}
      >
        {post.body}
      </Text>
    </View>
  );
}

function FollowRow({ author }: { author: ApiAuthor }) {
  const profile = useProfile(author.handle);
  const follow = useToggleFollow();
  const following = Boolean(profile.data?.viewer?.isFollowing);
  return (
    <Row
      icon={following ? UserCheck01Icon : UserAdd01Icon}
      label={following ? `Following ${author.displayName}` : `Follow ${author.displayName}`}
      onPress={() => follow.mutate({ userId: author.id, handle: author.handle, on: !following })}
    />
  );
}

/* ----------------------------------------------------- post actions ---- */

export function PostActionsSheet({
  post,
  visible,
  onClose,
  variant = "feed",
}: {
  post: ApiPost | null;
  visible: boolean;
  onClose: () => void;
  /** "detail" is the post page's menu: no big buttons, a Follow row instead. */
  variant?: "feed" | "detail";
}) {
  const toast = useToast();
  const like = useToggleLike();
  const save = useToggleSave();
  const remove = useDeletePost();
  const edit = useEditPost();
  const [sharing, setSharing] = useState(false);
  const [reporting, setReporting] = useState(false);
  // Kept after this sheet closes, so the report sheet still knows its post.
  const [reported, setReported] = useState<ApiPost | null>(null);
  // The post being edited, likewise kept while this sheet slides away.
  const [editing, setEditing] = useState<ApiPost | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const liked = Boolean(post?.viewer?.liked);
  const saved = Boolean(post?.viewer?.saved);
  const attribution = post?.author ? `Shared by ${post.author.displayName}` : "Shared anonymously";

  function go(href: Href) {
    onClose();
    router.push(href);
  }

  function report() {
    if (!post) return;
    // One sheet at a time: this one slides away, then Report rises.
    setReported(post);
    onClose();
    setTimeout(() => setReporting(true), 260);
  }

  function startEdit() {
    if (!post) return;
    setEditing(post);
    onClose();
    setTimeout(() => setEditOpen(true), 260);
  }

  function toggleComments() {
    if (!post) return;
    const off = !post.commentsOff;
    onClose();
    edit.mutate(
      { postId: post.id, commentsOff: off },
      {
        onSuccess: () => toast({ title: off ? "Comments turned off." : "Comments turned on.", tone: "success" }),
        onError: (error) => toast({ title: "Couldn't change comments", detail: errorText(error), tone: "error" }),
      },
    );
  }

  function confirmDelete() {
    if (!post || remove.isPending) return;
    const target = post;
    Alert.alert("Delete this post?", "It's removed for everyone, with its comments.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          remove.mutate(target, {
            onSuccess: () => {
              onClose();
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
              toast({ title: "Post deleted.", tone: "success" });
              // On its own page there's nothing left to look at.
              if (variant === "detail") goBack();
            },
            onError: (error) =>
              toast({
                title: "Could not delete",
                detail: errorText(error),
                tone: "error",
              }),
          }),
      },
    ]);
  }

  // Your own post: edit (text posts and captions), comments, delete.
  const ownRows =
    post?.viewer?.isAuthor ? (
      <>
        <Row icon={Edit02Icon} label="Edit" onPress={startEdit} />
        <Row
          icon={post.commentsOff ? Comment01Icon : CommentRemove01Icon}
          label={post.commentsOff ? "Turn on comments" : "Turn off comments"}
          onPress={toggleComments}
        />
        <Row icon={Delete02Icon} label={remove.isPending ? "Deleting…" : "Delete"} danger onPress={confirmDelete} />
      </>
    ) : null;

  return (
    <>
      <ShareSheet post={post} visible={sharing} onClose={() => setSharing(false)} />
      <ReportSheet post={reported} visible={reporting} onClose={() => setReporting(false)} />
      <EditPostSheet post={editing} visible={editOpen} onClose={() => setEditOpen(false)} />
      <PinSheet
        visible={visible && Boolean(post)}
        onClose={onClose}
        accessory={post ? <Preview post={post} /> : undefined}
      >
        {post ? (
          <View style={{ paddingHorizontal: 16 }}>
            <Text style={styles.caption}>{attribution}</Text>

            {variant === "detail" ? (
              <View>
                {post.author && !post.viewer?.isAuthor ? <FollowRow author={post.author} /> : null}
                {post.viewer?.isAuthor ? ownRows : (
                  <Row
                    icon={Flag02Icon}
                    label="Report"
                    onPress={report}
                  />
                )}
              </View>
            ) : (
              <>
                <View style={styles.bigRow}>
                  <BigButton
                    icon={FavouriteIcon}
                    label={liked ? "Liked" : "Like"}
                    leading={<LikeHeart liked={liked} size={20} />}
                    onPress={() => like.mutate({ post, on: !liked })}
                  />
                  <BigButton
                    icon={Comment01Icon}
                    label="Reply"
                    onPress={() => go({ pathname: "/post/[id]", params: { id: post.id } })}
                  />
                </View>

                <View style={{ paddingTop: 6 }}>
                  <Row
                    icon={SparklesIcon}
                    label="See more like this"
                    onPress={() => {
                      sendFeedback(post.id, "more");
                      onClose();
                    }}
                  />
                  <Row
                    icon={EyeClosedIcon}
                    label="See less like this"
                    onPress={() => {
                      sendFeedback(post.id, "less");
                      onClose();
                    }}
                  />
                  <Row
                    icon={Bookmark02Icon}
                    label={saved ? "Remove from saved" : "Save"}
                    onPress={() => {
                      onClose();
                      // Said once the server answers, not before.
                      save.mutateAsync({ post, on: !saved }).then(
                        () => toast({ title: saved ? "Removed from saved." : "Saved.", tone: "success" }),
                        (e: unknown) =>
                          toast({ title: saved ? "Couldn't remove it from saved" : "Couldn't save it", detail: errorText(e), tone: "error" }),
                      );
                    }}
                  />
                  <Row
                    icon={SentIcon}
                    label="Share"
                    onPress={() => {
                      // One sheet at a time: this one slides away, then Share rises.
                      onClose();
                      setTimeout(() => setSharing(true), 260);
                    }}
                  />
                  {post.viewer?.isAuthor ? (
                    ownRows
                  ) : (
                    <Row
                      icon={Flag02Icon}
                      label="Report"
                      onPress={report}
                    />
                  )}
                </View>
              </>
            )}
          </View>
        ) : null}
      </PinSheet>
    </>
  );
}

/* ------------------------------------------------------------- edit ---- */

/**
 * Change a post's text (or a photo's caption). Media, poll and topic stay as
 * they are; the server checks the new text like a new post and marks it edited.
 */
export function EditPostSheet({
  post,
  visible,
  onClose,
}: {
  post: ApiPost | null;
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const edit = useEditPost();
  const [draft, setDraft] = useState(post?.body ?? "");
  // Each time it opens, start from the post's current text.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(post?.body ?? "");
  }

  const body = draft.trim();
  const hasOther = Boolean(post && (post.media.length || post.poll));
  const changed = Boolean(post) && body !== (post?.body ?? "");
  const canSave = changed && (body.length > 0 || hasOther) && !edit.isPending;

  function save() {
    if (!post || !canSave) return;
    edit.mutate(
      { postId: post.id, body },
      {
        onSuccess: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          onClose();
          toast({ title: "Post updated.", tone: "success" });
        },
        onError: (error) => toast({ title: "Couldn't save", detail: errorText(error), tone: "error" }),
      },
    );
  }

  return (
    <PinSheet visible={visible && Boolean(post)} onClose={onClose} title="edit post">
      <View style={styles.editBody}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          maxLength={600}
          placeholder={hasOther ? "Add a caption" : "Say something"}
          placeholderTextColor={pin.muted}
          keyboardAppearance="dark"
          selectionColor="#EC5800"
          accessibilityLabel="Post text"
          style={[field, fieldMultiline, { maxHeight: 220 }]}
        />
        <Text style={styles.editHint}>
          {draft.length}/600 · people will see it was edited
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save"
          accessibilityState={{ disabled: !canSave }}
          disabled={!canSave}
          onPress={save}
          style={({ pressed }) => [styles.editSave, !canSave && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}
        >
          {edit.isPending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={buttonLabel}>save</Text>}
        </Pressable>
      </View>
    </PinSheet>
  );
}

/* ------------------------------------------------------------ share ---- */

const SHARE_TARGETS = [
  { key: "whatsapp", label: "WhatsApp", icon: WhatsappIcon, bg: "#25D366" },
  // Needs expo-clipboard in the build; hidden until then (lib/optional-native).
  ...(Clipboard
    ? [{ key: "copy", label: "Copy link", icon: Link01Icon, bg: pin.fill } as const]
    : []),
  { key: "messages", label: "Messages", icon: Message01Icon, bg: "#34C759" },
  { key: "telegram", label: "Telegram", icon: TelegramIcon, bg: "#229ED9" },
  { key: "story", label: "Story", icon: InstagramIcon, bg: "#C13584" },
  { key: "more", label: "More", icon: MoreHorizontalIcon, bg: pin.fill },
] as const;

/** The large card at the top of the share sheet. */
function ShareCardPreview({ post }: { post: ApiPost }) {
  const photo = post.media.find((m) => m.kind === "photo" || m.posterUrl);
  const color = cardFor(post);
  return (
    <View style={styles.sharePreview}>
      {photo ? (
        <Image
          source={{ uri: photo.kind === "photo" ? photo.url : (photo.posterUrl ?? undefined) }}
          alt=""
          contentFit="cover"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: color.bg, padding: 20, justifyContent: "center", overflow: "hidden" },
          ]}
        >
          <CardBackdrop card={color} />
          <Text
            style={{ color: color.fg, fontSize: 20, lineHeight: 25, fontWeight: "700" }}
            numberOfLines={9}
          >
            {post.body}
          </Text>
        </View>
      )}
    </View>
  );
}

/**
 * Where a post can go. "More" is the system sheet, which also covers copying
 * the link.
 */
export function ShareSheet({
  post,
  visible,
  onClose,
}: {
  post: ApiPost | null;
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const card = useShareCard(post ? toShareablePost(post) : undefined);
  const text = post ? `${post.body.slice(0, 200)}\n\n${postUrl(post.id)}` : "";

  function openUrl(url: string, app: string) {
    Linking.openURL(url).catch(() => toast({ title: `${app} isn't available on this device.` }));
  }

  function pick(key: (typeof SHARE_TARGETS)[number]["key"]) {
    // Any share route counts: sharing is the strongest "others should see
    // this" signal there is.
    if (post) trackPost("share", post);
    if (!post) return;
    const encoded = encodeURIComponent(text);
    if (key === "story") return card.shareStory();
    if (key === "copy" && Clipboard) {
      Clipboard.setStringAsync(postUrl(post.id)).catch(() => undefined);
      onClose();
      return toast({ title: "Link copied.", tone: "success" });
    }
    if (key === "messages") return openUrl(`sms:&body=${encoded}`, "Messages");
    if (key === "whatsapp") return openUrl(`whatsapp://send?text=${encoded}`, "WhatsApp");
    if (key === "telegram")
      return openUrl(
        `tg://msg_url?url=${encodeURIComponent(postUrl(post.id))}&text=${encodeURIComponent(post.body.slice(0, 200))}`,
        "Telegram",
      );
    Share.share({ message: text, url: postUrl(post.id) }).catch(() => undefined);
  }

  return (
    <PinSheet visible={visible && Boolean(post)} onClose={onClose} header={false} grabber>
      {post ? (
        <>
          <ShareCardSurface
            cardRef={card.cardRef}
            storyRef={card.storyRef}
            post={toShareablePost(post)}
          />
          <View style={{ alignItems: "center", paddingTop: 20, paddingBottom: 18 }}>
            <ShareCardPreview post={post} />
          </View>
          {/* The card and the link together: the art travels, and the link still brings people in. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share the card with the link"
            disabled={card.exporting}
            onPress={() => {
              trackPost("share", post);
              void card.shareCardWithLink();
            }}
            style={({ pressed }) => [styles.shareCardBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          >
            <Icon icon={Image01Icon} size={20} color="#FFFFFF" strokeWidth={1.9} />
            <Text style={styles.shareCardText}>{card.exportingFormat === "post" ? "preparing…" : "share card + link"}</Text>
          </Pressable>
          <View style={styles.shareDivider} />
          <Text accessibilityRole="header" style={styles.shareTitle}>
            or just the link
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.shareRow}
          >
            {SHARE_TARGETS.map((target) => (
              <Pressable
                key={target.key}
                accessibilityRole="button"
                accessibilityLabel={`Share via ${target.label}`}
                onPress={() => pick(target.key)}
                style={({ pressed }) => [styles.shareItem, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.shareTile, { backgroundColor: target.bg }]}>
                  <Icon icon={target.icon} size={28} color="#FFFFFF" strokeWidth={1.7} />
                </View>
                <Text numberOfLines={1} style={styles.shareLabel}>
                  {target.key === "story" && card.exportingFormat === "story"
                    ? "Preparing…"
                    : target.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
    </PinSheet>
  );
}

/* ----------------------------------------------------------- create ---- */

/**
 * Start creating: a post (the composer, where question and poll live too), a
 * circle or a foroom. Circle and foroom open their own sheets once this one
 * has slid away.
 */
const CREATE_OPTIONS = [
  { key: "post", label: "post", icon: PencilEdit02Icon },
  { key: "circle", label: "circle", icon: UnionCircleIcon },
  { key: "foroom", label: "foroom", icon: UserGroupIcon },
  { key: "live", label: "go live", icon: Radio01Icon },
] as const;

export function CreateSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [next, setNext] = useState<"circle" | "foroom" | "live" | null>(null);
  const { user } = useAuth();
  // Live rooms are for adults (the server enforces it too).
  const adult = user?.ageGroup === "adults" || user?.ageGroup === "young_adults";
  const options = CREATE_OPTIONS.filter((o) => o.key !== "live" || adult);
  return (
    <>
      <PinSheet visible={visible} onClose={onClose} title="start creating">
        <View style={styles.createRow}>
          {options.map((option) => (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityLabel={option.key === "post" ? "Write a post" : option.key === "live" ? "Go live" : `Start a ${option.label}`}
              onPress={() => {
                onClose();
                if (option.key === "post") {
                  router.push({ pathname: "/create", params: { format: "Thought" } });
                  return;
                }
                // Let this sheet finish sliding away before the next comes up.
                setTimeout(() => setNext(option.key), 280);
              }}
              style={({ pressed }) => [styles.createItem, pressed && { opacity: 0.75 }]}
            >
              <View style={styles.createTile}>
                <Icon icon={option.icon} size={26} color={pin.text} strokeWidth={1.6} />
              </View>
              <Text style={styles.createLabel}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      </PinSheet>
      <StartCircleSheet visible={next === "circle"} onClose={() => setNext(null)} />
      <StartForoomSheet visible={next === "foroom"} onClose={() => setNext(null)} />
      <GoLiveSheet visible={next === "live"} onClose={() => setNext(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  preview: {
    width: 114,
    height: 142,
    borderRadius: 14,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  caption: {
    marginTop: 18,
    marginBottom: 20,
    color: pin.text,
    fontSize: 16,
    textAlign: "center",
  },
  bigRow: { flexDirection: "row", gap: 6 },
  bigButton: {
    flex: 1,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  bigLabel: { color: pin.text, fontSize: 15, fontWeight: "600" },
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingHorizontal: 8,
  },
  rowLabel: { color: pin.text, fontSize: 17, fontWeight: "500" },
  editBody: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 10 },
  editHint: { ...hint, textAlign: "right", marginRight: 4 },
  editSave: {
    height: BUTTON_HEIGHT,
    borderRadius: BUTTON_HEIGHT / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EC5800",
    marginTop: 4,
  },
  createRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 18,
    paddingTop: 16,
    paddingBottom: 28,
  },
  createItem: { alignItems: "center", gap: 12 },
  createTile: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  createLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
  shareRow: {
    flexGrow: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  shareItem: { alignItems: "center", gap: 8, width: 64 },
  shareTile: {
    width: 60,
    height: 60,
    borderRadius: 18,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  sharePreview: {
    width: 210,
    height: 300,
    borderRadius: 24,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  shareCardBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 52, marginHorizontal: 20, marginBottom: 18, borderRadius: 26, backgroundColor: "#EC5800" },
  shareCardText: { color: "#FFFFFF", fontSize: 17, fontFamily: "TitanOne", lineHeight: 22 },
  shareDivider: { height: StyleSheet.hairlineWidth, backgroundColor: "#262626" },
  shareTitle: {
    color: pin.text,
    fontSize: 17,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
  },
  shareLabel: { color: pin.text, fontSize: 12, fontWeight: "500", textAlign: "center" },
});
