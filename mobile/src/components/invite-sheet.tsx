import {
  Message01Icon,
  MoreHorizontalIcon,
  UserGroupIcon,
  WhatsappIcon,
} from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, Share, StyleSheet, View } from "react-native";
import { useForum, useToggleMembership } from "@/api/forums";
import { useCreateInvite } from "@/api/invites";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { Clipboard } from "@/lib/optional-native";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

const TARGETS = [
  { key: "whatsapp", label: "WhatsApp", icon: WhatsappIcon, bg: "#25D366" },
  { key: "messages", label: "Messages", icon: Message01Icon, bg: "#34C759" },
  { key: "more", label: "More", icon: MoreHorizontalIcon, bg: pin.fill },
] as const;

/** The friendly note that travels with the link. */
function inviteMessage(forumName: string, url: string) {
  return `Come join me in "${forumName}" on forooms. It's a space for real conversations. Here's your invite: ${url}`;
}

/**
 * Invite friends into a forum: a preview of the invite, the link to copy, and
 * quick share targets. The link is created when the sheet first opens.
 */
export function InviteSheet({
  forumId,
  forumName,
  visible,
  onClose,
}: {
  forumId: string;
  forumName: string;
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const forum = useForum(forumId);
  const create = useCreateInvite(forumId);
  const [copied, setCopied] = useState(false);
  const url = create.data?.url ?? null;
  const color = forum.data?.color ?? ORANGE;

  // Only members can invite: the link is made once we know you're in.
  const member = Boolean(forum.data?.viewerRole);
  const join = useToggleMembership();
  const { mutate, isIdle, reset } = create;
  useEffect(() => {
    if (visible && isIdle && member) mutate();
  }, [visible, isIdle, member, mutate]);
  // Ask again each time it opens: the server hands back the same link unless
  // a moderator reset the links meanwhile.
  useEffect(() => {
    if (!visible) reset();
  }, [visible, reset]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  function copy() {
    if (!url || !Clipboard) return;
    Clipboard.setStringAsync(url)
      .then(() => setCopied(true))
      .catch((error) => toast({ title: "Could not copy", detail: errorText(error), tone: "error" }));
  }

  function pick(key: (typeof TARGETS)[number]["key"]) {
    if (!url) return;
    const message = inviteMessage(forumName, url);
    const encoded = encodeURIComponent(message);
    const open = (link: string, app: string) =>
      Linking.openURL(link).catch(() => toast({ title: `${app} isn't available on this device.` }));
    if (key === "whatsapp") return open(`whatsapp://send?text=${encoded}`, "WhatsApp");
    if (key === "messages") return open(`sms:&body=${encoded}`, "Messages");
    Share.share({ message, url }).catch(() => undefined);
  }

  return (
    <PinSheet visible={visible} onClose={onClose} title={`Invite to ${forumName}`}>
      <View style={styles.body}>
        {/* Preview of the invite */}
        <View
          accessible
          accessibilityLabel={`Invite card: You're invited to ${forumName}`}
          style={[styles.card, { backgroundColor: color }]}
        >
          <View style={styles.cardShade} />
          <View style={styles.cardTop}>
            <View style={styles.cardIcon}>
              <Icon icon={UserGroupIcon} size={20} color="#FFFFFF" strokeWidth={1.8} />
            </View>
            <BrandMark size={20} />
          </View>
          <View style={{ gap: 4 }}>
            <Text style={styles.cardEyebrow}>{"You're invited"}</Text>
            <Text numberOfLines={2} style={styles.cardTitle}>
              {forumName}
            </Text>
            {forum.data ? (
              <Text style={styles.cardMeta}>
                {formatCount(forum.data.memberCount)}{" "}
                {forum.data.memberCount === 1 ? "member" : "members"}
              </Text>
            ) : null}
          </View>
        </View>

        {/* The link */}
        <View style={styles.field}>
          {forum.data && !member ? (
            <View style={styles.notMember}>
              <Text style={styles.notMemberText}>Join {forumName} to invite people. Only members can bring others in.</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Join ${forumName}`}
                disabled={join.isPending}
                onPress={() =>
                  join.mutate(
                    { forumId, join: true },
                    { onError: (e) => toast({ title: "Couldn't join", detail: errorText(e), tone: "error" }) },
                  )
                }
                style={({ pressed }) => [styles.joinBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.joinBtnText}>{join.isPending ? "joining…" : "join"}</Text>
              </Pressable>
            </View>
          ) : url ? (
            <Text selectable numberOfLines={1} style={styles.link}>
              {url.replace(/^https?:\/\//, "")}
            </Text>
          ) : create.isError ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${errorText(create.error)} Try again`}
              onPress={() => create.mutate()}
              style={{ flex: 1 }}
            >
              <Text style={[styles.link, { color: pin.muted }]}>
                {errorText(create.error)} Tap to try again.
              </Text>
            </Pressable>
          ) : (
            <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <ActivityIndicator color={pin.muted} size="small" />
              <Text style={[styles.link, { color: pin.muted }]}>Making your link…</Text>
            </View>
          )}
          {Clipboard && url ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copied ? "Link copied" : "Copy invite link"}
              onPress={copy}
              style={({ pressed }) => [styles.copy, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.copyLabel}>{copied ? "Copied" : "Copy"}</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Share targets */}
        <View style={styles.targets}>
          {TARGETS.map((target) => (
            <Pressable
              key={target.key}
              accessibilityRole="button"
              accessibilityLabel={`Send invite via ${target.label}`}
              accessibilityState={{ disabled: !url }}
              disabled={!url}
              onPress={() => pick(target.key)}
              style={({ pressed }) => [
                styles.target,
                !url && { opacity: 0.4 },
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={[styles.targetTile, { backgroundColor: target.bg }]}>
                <Icon icon={target.icon} size={26} color="#FFFFFF" strokeWidth={1.7} />
              </View>
              <Text numberOfLines={1} style={styles.targetLabel}>
                {target.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  notMember: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  notMemberText: { flex: 1, color: pin.text, fontSize: 14, lineHeight: 19 },
  joinBtn: { height: 36, paddingHorizontal: 18, borderRadius: 18, justifyContent: "center", backgroundColor: ORANGE },
  joinBtnText: { color: "#FFFFFF", fontSize: 15, fontFamily: "TitanOne", lineHeight: 20 },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 20, gap: 18 },
  card: {
    height: 190,
    borderRadius: 24,
    borderCurve: "continuous",
    overflow: "hidden",
    padding: 20,
    justifyContent: "space-between",
  },
  cardShade: {
    position: "absolute",
    inset: 0,
    experimental_backgroundImage:
      "linear-gradient(to bottom, rgba(0,0,0,.05) 0%, rgba(0,0,0,.25) 45%, rgba(0,0,0,.7) 100%)",
  },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,.2)",
  },
  cardEyebrow: { color: "#FFFFFF", opacity: 0.85, fontSize: 13, fontWeight: "500" },
  cardTitle: { color: "#FFFFFF", fontSize: 26, lineHeight: 31, fontWeight: "600" },
  cardMeta: { color: "#FFFFFF", opacity: 0.8, fontSize: 13 },
  field: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 16,
    paddingRight: 6,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: pin.hairline,
  },
  link: { flex: 1, color: pin.text, fontSize: 15 },
  copy: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderCurve: "continuous",
    justifyContent: "center",
    backgroundColor: pin.text,
  },
  copyLabel: { color: "#111111", fontSize: 15, fontWeight: "600" },
  targets: { flexDirection: "row", justifyContent: "center", gap: 28 },
  target: { alignItems: "center", gap: 8, width: 72 },
  targetTile: {
    width: 60,
    height: 60,
    borderRadius: 18,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  targetLabel: { color: pin.text, fontSize: 12, fontWeight: "500", textAlign: "center" },
});
