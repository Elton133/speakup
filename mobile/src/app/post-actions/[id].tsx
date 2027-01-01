import {
  ArrowRight01Icon,
  Bookmark02Icon,
  Cancel01Icon,
  Delete02Icon,
  Flag02Icon,
  HelpCircleIcon,
  Image01Icon,
  UserBlock01Icon,
  VolumeOffIcon,
} from "@hugeicons/core-free-icons";
import { useLocalSearchParams } from "expo-router";
import { useState, type ComponentProps } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { SkeletonList, ErrorState } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { useDeletePost, usePost, useToggleSave } from "@/api/posts";
import { ShareCardSurface, useShareCard } from "@/components/share-card";
import { toShareablePost } from "@/components/shareable-post-card";
import { authorHandle } from "@/components/avatar";
import { pin } from "@/theme/pin";
import { goBack } from "@/lib/navigation";
import { report, useSetBlocked, useSetTopicMuted } from "@/api/account";

const DANGER = "#FF5C70";

type IconType = ComponentProps<typeof Icon>["icon"];

const reasons = [
  { title: "Spam", detail: "Misleading or repetitive posts" },
  { title: "Scam", detail: "Fake offers, impersonation, misleading links" },
  { title: "Sexual content", detail: "Nudity or sexualised content, anything involving minors" },
  { title: "Self-harm", detail: "Eating disorders, cutting, suicide" },
  { title: "False information", detail: "Misleading claims presented as fact" },
  { title: "Hate", detail: "Prejudice, slurs, attacks on a group" },
  { title: "Harassment", detail: "Insults, threats, bullying" },
  { title: "Violence", detail: "Violent images or promotion of violence" },
  { title: "Privacy", detail: "Private photos or personal information" },
  { title: "Other", detail: "Something else" },
];

export default function PostActionsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = usePost(id);
  const post = query.data;
  const deletePost = useDeletePost();
  const toggleSave = useToggleSave();
  const setBlocked = useSetBlocked();
  const setMuted = useSetTopicMuted();
  // One surface, for one post. Mounting this per row in the feed would put a
  // hidden 360pt render behind every post on screen.
  const share = useShareCard(post ? toShareablePost(post) : undefined);
  const [reporting, setReporting] = useState(false);
  const toast = useToast();
  function done(message: string) {
    // Close first so the toast lands on the screen underneath, not on a sheet
    // that is about to disappear.
    goBack();
    toast({ title: message, tone: "success" });
  }
  /**
   * Closes the sheet now and says how it went once the server answers. A
   * promise rather than mutate callbacks, which stop firing once this sheet
   * has unmounted.
   */
  function closeThenReport(work: Promise<unknown>, success: string, failure: string) {
    goBack();
    work.then(
      () => toast({ title: success, tone: "success" }),
      (error: unknown) => toast({ title: failure, detail: errorText(error), tone: "error" }),
    );
  }
  if (query.isPending) {
    return (
      <View style={[styles.sheet, { paddingTop: 20 }]}>
        <SkeletonList rows={3} />
      </View>
    );
  }
  if (query.error || !post) {
    return (
      <View style={styles.sheet}>
        <ErrorState error={query.error} onRetry={query.refetch} title="That post is gone." />
      </View>
    );
  }

  return (
    <View style={styles.sheet}>
      <ShareCardSurface cardRef={share.cardRef} post={toShareablePost(post)} />
      {/* Two things keep this sheet from rendering blank, and both are easy to
          undo by accident.

          1. This non-scrolling first child. When the ScrollView is the FIRST
             subview of the sheet's view controller, UIKit applies its automatic
             content inset — measured against the window, not the sheet — and
             the entire screen is pushed out of view.
          2. `contentInsetAdjustmentBehavior="never"` below. Omitting the prop
             is NOT the same as disabling it: iOS defaults it to "automatic".

          `PageHeader` used to sit here and caused the same bug from the other
          side: it adds the window's top safe-area inset and a back button,
          neither of which belongs in a sheet that starts partway down the
          screen and is dismissed by its grabber. */}
      <View style={styles.titleBar}>
        <View style={styles.titleSide}>
          {reporting ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={12}
              onPress={() => goBack()}
            >
              <Icon icon={Cancel01Icon} size={26} color={pin.text} strokeWidth={1.6} />
            </Pressable>
          ) : null}
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          {reporting ? "Report post" : "Post options"}
        </Text>
        <View style={styles.titleSide} />
      </View>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: 28 }}
      >
        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          {!reporting ? (
            <View style={styles.preview}>
              <Text style={styles.previewMeta}>{authorHandle(post.author)}</Text>
              <Text numberOfLines={3} style={styles.previewBody}>
                {post.body}
              </Text>
            </View>
          ) : null}
          {!reporting ? (
            <View>
              {/* The author's own post: delete is the action they came for. */}
              {post.viewer?.isAuthor ? (
                <Action
                  icon={Delete02Icon}
                  title={deletePost.isPending ? "Deleting…" : "Delete post"}
                  detail="This removes it for everyone"
                  danger
                  onPress={() => {
                    if (deletePost.isPending) return;
                    Alert.alert("Delete this post?", "It's removed for everyone, with its comments.", [
                      { text: "Cancel", style: "cancel" },
                      { text: "Delete", style: "destructive", onPress: () => deletePost.mutate(post, {
                      onSuccess: () => done("Post deleted."),
                      onError: (error) => {
                        goBack();
                        toast({
                          title: "Could not delete",
                          detail: errorText(error),
                          tone: "error",
                        });
                      },
                    }) },
                    ]);
                  }}
                />
              ) : null}
              <Action
                icon={Image01Icon}
                title={share.exporting ? "Preparing image…" : "Share as image"}
                detail="A card you can post anywhere"
                onPress={() => {
                  if (share.exporting) return;
                  // Not wrapped in `done()`: the share sheet has to open over
                  // this one, and dismissing the sheet first cancels it.
                  share.shareCard();
                }}
              />
              <Action
                icon={Bookmark02Icon}
                title={post.viewer?.saved ? "Remove from saved" : "Save post"}
                detail={post.viewer?.saved ? "Take it out of your library" : "Keep it in your library"}
                onPress={() => {
                  const on = !post.viewer?.saved;
                  closeThenReport(
                    toggleSave.mutateAsync({ post, on }),
                    on ? "Saved." : "Removed from saved.",
                    on ? "Couldn't save it" : "Couldn't remove it from saved",
                  );
                }}
              />
              {post.topic ? (
                <Action
                  icon={VolumeOffIcon}
                  title={`Mute ${post.topic}`}
                  detail="See fewer posts about it. Undo in Muted topics"
                  onPress={() => {
                    const topic = post.topic!;
                    closeThenReport(setMuted.mutateAsync({ topic, muted: true }), `Muted ${topic}.`, "Couldn't mute it");
                  }}
                />
              ) : null}
              {post.author && !post.viewer?.isAuthor ? (
                <Action
                  icon={UserBlock01Icon}
                  title={`Block ${authorHandle(post.author)}`}
                  detail="They can't see your posts or message you"
                  onPress={() => {
                    const author = post.author!;
                    Alert.alert(`Block ${authorHandle(author)}?`, "They won't be able to see your profile or posts, follow you or message you. They aren't told.", [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Block",
                        style: "destructive",
                        onPress: () =>
                          setBlocked.mutate(
                            { userId: author.id, blocked: true },
                            {
                              onSuccess: () => done(`${author.displayName} is blocked.`),
                              onError: (error) => toast({ title: "Couldn't block", detail: errorText(error), tone: "error" }),
                            },
                          ),
                      },
                    ]);
                  }}
                />
              ) : null}
              <Action
                icon={HelpCircleIcon}
                title="Why am I seeing this?"
                detail={post.reason ?? "Based on topics and people you follow"}
                onPress={() =>
                  toast({
                    title: "Why this post",
                    detail:
                      post.reason ??
                      (post.topic
                        ? `It's in ${post.topic}, and your feed leans on what you follow and read.`
                        : "Your feed leans on the topics and people you follow and read."),
                  })
                }
              />
              {post.viewer?.isAuthor ? null : (
                <Action
                  icon={Flag02Icon}
                  title="Report post"
                  detail="Tell us what is wrong"
                  danger
                  onPress={() => setReporting(true)}
                />
              )}
            </View>
          ) : (
            <View>
              {/* Picking a reason is the submission, as in the reference
                  design: one tap, no extra confirm step. */}
              {reasons.map((item) => (
                <Pressable
                  key={item.title}
                  accessibilityRole="button"
                  accessibilityLabel={item.title}
                  accessibilityHint={item.detail}
                  onPress={() => {
                    // Sent in the background; retried once, as in the report sheet.
                    const send = () => report({ targetType: "post", targetId: post.id, reason: item.title });
                    const retry = () => new Promise((resolve) => setTimeout(resolve, 3000)).then(send);
                    closeThenReport(
                      send().catch(retry),
                      "Thanks for telling us. Our team will look at it.",
                      "Couldn't send your report",
                    );
                  }}
                  style={({ pressed }) => [styles.reason, pressed && { opacity: 0.6 }]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.reasonLabel}>{item.title}</Text>
                    <Text numberOfLines={1} style={styles.reasonDetail}>
                      {item.detail}
                    </Text>
                  </View>
                  <Icon icon={ArrowRight01Icon} size={20} color={pin.text} strokeWidth={2} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** The sheet row from home-sheets: icon and a 17pt label, with a grey line under it. */
function Action({
  icon,
  title,
  detail,
  danger,
  onPress,
}: {
  icon: IconType;
  title: string;
  detail: string;
  danger?: boolean;
  onPress: () => void;
}) {
  const color = danger ? DANGER : pin.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={detail}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Icon icon={icon} size={22} color={color} strokeWidth={1.6} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.rowLabel, { color }]}>{title}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: pin.sheet },
  titleBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 22,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  titleSide: { width: 44 },
  title: { flex: 1, color: pin.text, fontSize: 17, fontWeight: "600", textAlign: "center" },
  preview: {
    padding: 14,
    gap: 4,
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  previewMeta: { color: pin.muted, fontSize: 13 },
  previewBody: { color: pin.text, fontSize: 15, lineHeight: 21 },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  rowLabel: { fontSize: 17, fontWeight: "500" },
  rowDetail: { color: pin.muted, fontSize: 13 },
  reason: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 18,
  },
  reasonLabel: { color: pin.text, fontSize: 17, fontWeight: "500" },
  reasonDetail: { color: pin.muted, fontSize: 14 },
});
