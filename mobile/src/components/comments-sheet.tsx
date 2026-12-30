import { Add01Icon, CircleArrowUp01Icon, SentIcon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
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
import { flattenPages, useCreatePost, useReplies } from "@/api/posts";
import type { ApiPost } from "@/api/types";
import { relativeTime } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** One-tap replies that keep a conversation going. */
const QUICK_REPLIES = ["So true", "Tell me more", "Same here", "Thanks for sharing"];

function Comment({ reply }: { reply: ApiPost }) {
  const name = reply.author?.displayName ?? "Anonymous";
  return (
    <View style={styles.comment}>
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
        </Text>
        <Text style={styles.commentBody}>{reply.body}</Text>
      </View>
    </View>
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
  const [draft, setDraft] = useState("");
  const rows = flattenPages(replies.data);
  const count = post.counts.replies;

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
        renderItem={({ item }) => <Comment reply={item} />}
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
              <Text style={styles.emptyDetail}>Say the first honest thing.</Text>
            </View>
          )
        }
      />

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
  plus: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  input: {
    flex: 1,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  inputText: { flex: 1, color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex", padding: 0 },
});
