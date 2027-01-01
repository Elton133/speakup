import { Add01Icon, CircleArrowUp01Icon, SentIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinSheet } from "@/components/pin-sheet";
import { PinAvatar } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { ReportSheet } from "@/components/report-sheet";
import { flattenPages, useCreatePost, useDeletePost, useReplies } from "@/api/posts";
import type { ApiPost } from "@/api/types";
import { relativeTime } from "@/lib/format";
import { pin } from "@/theme/pin";
import { FIELD_FILL, fieldBox, fieldInput } from "@/theme/field";

const ORANGE = "#EC5800";

/** One-tap replies that keep a conversation going. */
const QUICK_REPLIES = ["So true", "Tell me more", "Same here", "Thanks for sharing"];

function Comment({ reply, onLongPress }: { reply: ApiPost; onLongPress?: () => void }) {
  const name = reply.author?.displayName ?? "Anonymous";
  return (
    <Pressable
      disabled={!onLongPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityHint={onLongPress ? "Long-press for options" : undefined}
      accessibilityActions={onLongPress ? [{ name: "longpress", label: "Options" }] : undefined}
      onAccessibilityAction={() => onLongPress?.()}
      style={({ pressed }) => [styles.comment, pressed && { backgroundColor: "#121212" }]}
    >
      <Pressable
        disabled={!reply.author}
        onPress={() =>
          reply.author && router.push({ pathname: "/member/[id]", params: { id: reply.author.id } })
        }
      >
        <PinAvatar
          name={name}
          color={reply.author?.avatarColor ?? pin.fill}
          url={reply.author?.avatarUrl}
          size={36}
        />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.commentMeta}>
          <Text style={styles.commentName}>{name}</Text>
          {"  "}
          {relativeTime(reply.createdAt)}
          {reply.editedAt ? " · edited" : ""}
        </Text>
        <Text style={styles.commentBody}>{reply.body}</Text>
      </View>
    </Pressable>
  );
}

export function CommentsSheet({
  post,
  visible,
  onClose,
  onShare,
}: {
  post: ApiPost;
  visible: boolean;
  onClose: () => void;
  onShare: () => void;
}) {
  const toast = useToast();
  const replies = useReplies(visible ? post.id : undefined);
  const create = useCreatePost();
  const remove = useDeletePost();
  const [draft, setDraft] = useState("");
  const [reporting, setReporting] = useState<ApiPost | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const rows = flattenPages(replies.data);
  const count = post.counts.replies;
  const commentsOff = Boolean(post.commentsOff);
  const ownPost = Boolean(post.viewer?.isAuthor);

  /**
   * Long-press a comment: delete your own; on your own post, remove anyone's;
   * report other people's.
   */
  function options(reply: ApiPost) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    const mine = Boolean(reply.viewer?.isAuthor);
    const canRemove = mine || ownPost;
    const del = () =>
      Alert.alert(
        mine ? "Delete your comment?" : "Remove this comment?",
        mine ? undefined : "It's removed from your post for everyone.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: mine ? "Delete" : "Remove",
            style: "destructive",
            onPress: () =>
              remove.mutate(reply, {
                onSuccess: () => toast({ title: mine ? "Comment deleted." : "Comment removed.", tone: "success" }),
                onError: (error) => toast({ title: "Couldn't remove it", detail: errorText(error), tone: "error" }),
              }),
          },
        ],
      );
    const rep = () => {
      setReporting(reply);
      setReportOpen(true);
    };
    Alert.alert(mine ? "Your comment" : `Comment by ${reply.author?.displayName ?? "someone"}`, undefined, [
      ...(canRemove ? [{ text: mine ? "Delete" : "Remove comment", style: "destructive" as const, onPress: del }] : []),
      ...(mine ? [] : [{ text: "Report", onPress: rep }]),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }

  function send(text: string) {
    const body = text.trim();
    if (!body || create.isPending) return;
    setDraft("");
    create.mutate(
      { body, parentId: post.id },
      {
        onError: (error) => {
          setDraft(body);
          toast({ title: "Comment not sent", detail: errorText(error), tone: "error" });
        },
      },
    );
  }

  return (
    <PinSheet
      visible={visible}
      onClose={onClose}
      heightRatio={0.86}
      grabber
      divider
      title={count === 1 ? "1 comment" : `${count} comments`}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share"
          hitSlop={12}
          onPress={onShare}
        >
          <Icon icon={SentIcon} size={24} color={pin.text} strokeWidth={1.6} />
        </Pressable>
      }
    >
      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Comment reply={item} onLongPress={post.viewer ? () => options(item) : undefined} />
        )}
        keyboardShouldPersistTaps="handled"
        // Scrolling down through the comments drags the keyboard away with it.
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingVertical: 12, flexGrow: 1 }}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (replies.hasNextPage && !replies.isFetchingNextPage) replies.fetchNextPage();
        }}
        ListEmptyComponent={
          replies.isPending ? (
            <ActivityIndicator color={pin.muted} style={{ marginTop: 32 }} />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No comments yet</Text>
              <Text style={styles.emptyDetail}>
                {commentsOff ? "Comments are off for this post." : "Say the first honest thing."}
              </Text>
            </View>
          )
        }
      />

      {commentsOff ? (
        <View style={[styles.footer, styles.off]}>
          <Text style={styles.offText}>
            {ownPost
              ? "You turned comments off. Turn them back on from the post's … menu."
              : "Comments are off for this post."}
          </Text>
        </View>
      ) : (
      <View style={styles.footer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.quickRow}
        >
          {QUICK_REPLIES.map((text) => (
            <Pressable
              key={text}
              accessibilityRole="button"
              accessibilityLabel={`Reply ${text}`}
              onPress={() => send(text)}
              style={({ pressed }) => [styles.quick, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.quickLabel}>{text}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.inputRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Write a longer reply"
            onPress={() => {
              onClose();
              router.push({ pathname: "/speak-up/[id]", params: { id: post.id } });
            }}
            style={styles.plus}
          >
            <Icon icon={Add01Icon} size={24} color={pin.text} strokeWidth={1.6} />
          </Pressable>
          <View style={styles.input}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={() => send(draft)}
              placeholder="Add a comment"
              placeholderTextColor={pin.muted}
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              accessibilityLabel="Add a comment"
              style={styles.inputText}
            />
            {draft.trim() ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send"
                hitSlop={8}
                onPress={() => send(draft)}
              >
                <Icon icon={CircleArrowUp01Icon} size={22} color={ORANGE} strokeWidth={1.8} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
      )}
      <ReportSheet
        post={null}
        target={reporting ? { type: "post", id: reporting.id, noun: "comment" } : null}
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
      />
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  comment: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  commentMeta: { color: pin.muted, fontSize: 13 },
  commentName: { color: pin.text, fontSize: 15, fontWeight: "600" },
  commentBody: { color: pin.text, fontSize: 15, lineHeight: 21 },
  empty: { alignItems: "center", paddingTop: 48, gap: 6 },
  emptyTitle: { color: pin.text, fontSize: 17, fontWeight: "600" },
  emptyDetail: { color: pin.muted, fontSize: 15 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#262626",
    paddingTop: 10,
    gap: 10,
  },
  off: { paddingHorizontal: 24, paddingBottom: 14, alignItems: "center" },
  offText: { color: pin.muted, fontSize: 14, lineHeight: 19, textAlign: "center" },
  quickRow: { gap: 8, paddingHorizontal: 16 },
  quick: {
    height: 36,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  quickLabel: { color: pin.text, fontSize: 14, fontWeight: "500" },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
  plus: { width: 50, height: 50, borderRadius: 18, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: FIELD_FILL },
  input: { ...fieldBox, flex: 1 },
  inputText: { ...fieldInput },
});
