import { ArrowLeft01Icon, BubbleChatAddIcon, Cancel01Icon, Link01Icon, MailAccount01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, Share, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { EmptyState, ListState, SkeletonList } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { useCircles, useOpenRoom, useRooms } from "@/api/social";
import { useSearch } from "@/api/search";
import { relativeTime } from "@/lib/format";
import { pin } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";

const ORANGE = "#EC5800";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

type Row = {
  key: string;
  kind: "dm" | "circle";
  id: string;
  name: string;
  avatar: { name: string; color: string; url: string | null };
  preview: string;
  at: string | null;
  unread: boolean;
};

/**
 * Messages: your one-on-one chats and circles in one list, newest first.
 * "DMs" narrows it to people. Chats from people you don't follow wait in
 * Requests until you follow them back.
 */
export default function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const rooms = useRooms();
  const circles = useCircles();
  const pull = usePullRefresh(() => Promise.all([rooms.refetch(), circles.refetch()]));
  const [filter, setFilter] = useState<"all" | "dms">("all");
  const [searching, setSearching] = useState(false);
  const [needle, setNeedle] = useState("");
  const [composing, setComposing] = useState(false);

  const requests = (rooms.data ?? []).filter((r) => r.request);
  const dms = (rooms.data ?? []).filter((r) => !r.request);
  const rows = useMemo<Row[]>(() => {
    const people: Row[] = dms.map((r) => ({
      key: `dm:${r.id}`,
      kind: "dm",
      id: r.id,
      name: r.with.displayName,
      avatar: { name: r.with.displayName, color: r.with.avatarColor, url: r.with.avatarUrl },
      preview: `${r.lastFromMe ? "You: " : ""}${r.lastMessagePreview}`,
      at: r.lastMessageAt,
      unread: r.unread,
    }));
    const groups: Row[] =
      filter === "all"
        ? (circles.data?.circles ?? [])
            .filter((c) => c.lastMessageAt)
            .map((c) => ({
              key: `circle:${c.id}`,
              kind: "circle",
              id: c.id,
              name: c.name,
              avatar: { name: c.name, color: c.color, url: null },
              preview: c.description || "Circle",
              at: c.lastMessageAt,
              unread: c.unread,
            }))
        : [];
    const q = needle.trim().toLowerCase();
    return [...people, ...groups]
      .filter((r) => !q || r.name.toLowerCase().includes(q))
      .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  }, [dms, circles.data, filter, needle]);

  function open(row: Row) {
    if (row.kind === "dm") router.push({ pathname: "/rooms/[id]", params: { id: row.id, name: row.name } } as unknown as Href);
    else router.push({ pathname: "/circles/[id]", params: { id: row.id, name: row.name } } as unknown as Href);
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={12} onPress={() => router.back()} style={styles.back}>
          <Icon icon={ArrowLeft01Icon} size={26} color={pin.text} strokeWidth={1.6} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          chats
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={requests.length ? `Chat requests, ${requests.length}` : "Chat requests"}
          hitSlop={10}
          onPress={() => router.push("/rooms/requests" as Href)}
          style={styles.requests}
        >
          <Icon icon={MailAccount01Icon} size={24} color={pin.text} strokeWidth={1.7} />
          {requests.length ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{requests.length}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <View style={styles.filters}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search chats"
          onPress={() => {
            setSearching((s) => !s);
            setNeedle("");
          }}
          style={styles.searchButton}
        >
          <Icon icon={searching ? Cancel01Icon : Search01Icon} size={22} color={pin.text} strokeWidth={1.8} />
        </Pressable>
        {searching ? (
          <TextInput
            autoFocus
            value={needle}
            onChangeText={setNeedle}
            placeholder="Search chats"
            placeholderTextColor={pin.muted}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            style={styles.searchInput}
          />
        ) : (
          <View style={styles.segment} accessibilityRole="tablist">
            {(["all", "dms"] as const).map((f) => {
              const on = filter === f;
              return (
                <Pressable
                  key={f}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => undefined);
                    setFilter(f);
                  }}
                  style={[styles.segmentItem, on && styles.segmentOn]}
                >
                  <Text style={[styles.segmentLabel, !on && { color: pin.muted }]}>
                    {f === "all" ? "all" : `DMs${dms.length ? ` ${dms.length}` : ""}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        contentContainerStyle={{ paddingBottom: insets.bottom + 110, flexGrow: 1 }}
        ListEmptyComponent={
          <ListState
            isLoading={rooms.isLoading}
            error={rooms.error}
            onRetry={rooms.refetch}
            skeleton={<SkeletonList rows={5} />}
            empty={
              <EmptyState
                title={needle ? "No chats match that" : "No chats yet"}
                detail={needle ? "Try another name." : "Say hi to someone. Tap the orange button to start."}
              />
            }
          />
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.name}${item.unread ? ", unread" : ""}: ${item.preview}`}
            onPress={() => open(item)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            <View style={styles.unreadSlot}>{item.unread ? <View style={styles.dot} /> : null}</View>
            <PinAvatar name={item.avatar.name} color={item.avatar.color} url={item.avatar.url} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                <Text numberOfLines={1} style={[styles.name, { flexShrink: 1 }]}>
                  {item.name}
                </Text>
                {item.at ? <Text style={styles.time}>{relativeTime(item.at)}</Text> : null}
              </View>
              <Text numberOfLines={1} style={[styles.preview, item.unread && { color: pin.text, fontWeight: "600" }]}>
                {item.preview}
              </Text>
            </View>
          </Pressable>
        )}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New chat"
        onPress={() => setComposing(true)}
        style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 24 }, pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] }]}
      >
        <Icon icon={BubbleChatAddIcon} size={28} color="#FFFFFF" strokeWidth={1.8} />
      </Pressable>

      <NewMessageSheet visible={composing} onClose={() => setComposing(false)} />
    </View>
  );
}

/**
 * New message: find anyone by name or @handle. If they don't follow you, the
 * chat lands in their requests and they can answer once they follow back.
 */
function NewMessageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const { user } = useAuth();
  const [to, setTo] = useState("");
  const found = useSearch(visible ? to : "", "people");
  const open = useOpenRoom();

  function start(userId: string, name: string) {
    open.mutate(userId, {
      onSuccess: ({ room }) => {
        onClose();
        setTo("");
        router.push({ pathname: "/rooms/[id]", params: { id: room.id, name } } as unknown as Href);
      },
      onError: (err) => toast({ title: "Can't message them", detail: errorText(err), tone: "error" }),
    });
  }

  return (
    <PinSheet visible={visible} onClose={onClose} heightRatio={0.92} grabber title="new chat">
      <View style={styles.toRow}>
        <Text style={styles.toLabel}>to:</Text>
        <TextInput
          value={to}
          onChangeText={setTo}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="search people"
          placeholderTextColor={pin.muted}
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          style={styles.toInput}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          Share.share({
            message: `Come talk with me on forooms: ${WEB}/@${user?.handle ?? ""}`,
          }).catch(() => undefined)
        }
        style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.7 }]}
      >
        <View style={styles.linkIcon}>
          <Icon icon={Link01Icon} size={22} color={pin.text} strokeWidth={1.8} />
        </View>
        <Text style={styles.linkText}>invite a friend via link</Text>
      </Pressable>
      <FlatList
        data={found.data?.people ?? []}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          to.trim() && !found.isFetching ? <Text style={styles.noUsers}>No people found</Text> : null
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Message ${item.displayName}`}
            disabled={open.isPending}
            onPress={() => start(item.id, item.displayName)}
            style={({ pressed }) => [styles.personRow, pressed && { opacity: 0.7 }]}
          >
            <PinAvatar name={item.displayName} color={item.avatarColor} url={item.avatarUrl} size={44} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.name}>
                {item.displayName}
              </Text>
              <Text numberOfLines={1} style={styles.preview}>
                @{item.handle}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingBottom: 10 },
  back: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, color: pin.text, fontSize: 30, fontFamily: "TitanOne", lineHeight: 38 },
  requests: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: 4, right: 2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: ORANGE, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  filters: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  searchButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  searchInput: { flex: 1, height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: "#121212", color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex" },
  segment: { flex: 1, flexDirection: "row", height: 44, padding: 4, borderRadius: 22, backgroundColor: "#121212" },
  segmentItem: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 18 },
  segmentOn: { backgroundColor: "#262626" },
  segmentLabel: { color: pin.text, fontSize: 15, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingRight: 16, paddingVertical: 10 },
  unreadSlot: { width: 18, alignItems: "center" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  name: { color: pin.text, fontSize: 16, fontWeight: "700" },
  time: { color: pin.muted, fontSize: 12 },
  preview: { color: pin.muted, fontSize: 14 },
  fab: { position: "absolute", right: 20, width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  toRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, height: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#262626" },
  toLabel: { color: pin.text, fontSize: 16, fontWeight: "600" },
  toInput: { flex: 1, color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex" },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#262626" },
  linkIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#1A1A1A", alignItems: "center", justifyContent: "center" },
  linkText: { color: pin.text, fontSize: 16, fontWeight: "600" },
  personRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  noUsers: { color: pin.muted, fontSize: 16, textAlign: "center", paddingTop: 32 },
});
