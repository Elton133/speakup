import { ArrowRight01Icon, Copy01Icon, Link01Icon, Share03Icon, UserGroup03Icon } from "@hugeicons/core-free-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Pressable, Share, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinSheet } from "@/components/pin-sheet";
import { useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { useInvites } from "@/api/users";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

/**
 * Invite friends (the person+ icon): the gold "bring 3 friends" card with
 * your progress, your personal invite link to copy or share, and a way into
 * Make friends. Friends who sign up through your link count toward early
 * access to new features.
 */
export function FindFriendsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const invites = useInvites(visible);
  const handle = invites.data?.handle ?? user?.handle ?? "";
  const link = `${WEB}/join/${handle}`;
  const joined = invites.data?.joined ?? 0;
  const goal = invites.data?.goal ?? 3;
  const unlocked = Boolean(invites.data?.earlyAccess);

  function share() {
    Share.share({ message: `Come talk with me on forooms 🧡 ${link}`, url: link }).catch(() => undefined);
  }
  async function copy() {
    await Clipboard.setStringAsync(link);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    toast({ title: "Link copied", tone: "success" });
  }

  return (
    <PinSheet visible={visible} onClose={onClose} heightRatio={0.88} grabber title="invite friends">
      <View style={styles.body}>
        {/* The gold card */}
        <View style={styles.gold}>
          <Svg style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#FFE58A" />
                <Stop offset="0.55" stopColor="#FFC94A" />
                <Stop offset="1" stopColor="#F59E1B" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#gold)" />
          </Svg>
          <Text style={styles.wave}>👋</Text>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.goldTitle}>{unlocked ? "You've got early access 🎉" : `bring ${goal} friends on board,`}</Text>
            <Text style={styles.goldText}>
              {unlocked ? "Thanks for bringing your people. New features reach you first." : "get early access to new features"}
            </Text>
            {unlocked ? null : (
              <View style={styles.progress}>
                {Array.from({ length: goal }, (_, i) => (
                  <View key={i} style={[styles.pip, i < joined && styles.pipOn]} />
                ))}
                <Text style={styles.progressText}>
                  {joined} of {goal} joined
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Invite via link */}
        <View style={styles.row}>
          <View style={styles.rowIcon}>
            <Icon icon={Link01Icon} size={22} color={pin.text} strokeWidth={1.8} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>invite via link</Text>
            <Text numberOfLines={1} style={styles.rowSub}>
              {link.replace(/^https?:\/\//, "")}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Copy invite link" onPress={copy} hitSlop={6} style={styles.smallButton}>
            <Icon icon={Copy01Icon} size={18} color={pin.text} strokeWidth={1.8} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Share invite link" onPress={share} style={styles.shareButton}>
            <Icon icon={Share03Icon} size={16} color={pin.text} strokeWidth={1.8} />
            <Text style={styles.shareText}>share</Text>
          </Pressable>
        </View>

        {/* Make friends */}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClose();
            router.push("/make-friends");
          }}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
        >
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.cardTitle}>make friends on forooms</Text>
            <Text style={styles.cardText}>Meet interesting people, one at a time. Follow the ones you like.</Text>
          </View>
          <View style={styles.cardIcon}>
            <Icon icon={UserGroup03Icon} size={26} color={pin.text} strokeWidth={1.7} />
          </View>
          <Icon icon={ArrowRight01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
        </Pressable>
      </View>
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 8, gap: 18 },
  gold: { flexDirection: "row", alignItems: "center", gap: 14, padding: 18, borderRadius: 24, borderCurve: "continuous", overflow: "hidden" },
  wave: { fontSize: 34 },
  goldTitle: { color: "#1A1205", fontSize: 17, fontWeight: "800" },
  goldText: { color: "#3A2A08", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  progress: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  pip: { width: 22, height: 6, borderRadius: 3, backgroundColor: "rgba(26,18,5,0.18)" },
  pipOn: { backgroundColor: "#1A1205" },
  progressText: { color: "#3A2A08", fontSize: 12, fontWeight: "700", marginLeft: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#1A1A1A" },
  rowTitle: { color: pin.text, fontSize: 17, fontWeight: "700" },
  rowSub: { color: pin.muted, fontSize: 13 },
  smallButton: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "#1A1A1A" },
  shareButton: { flexDirection: "row", alignItems: "center", gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: "#1A1A1A" },
  shareText: { color: pin.text, fontSize: 15, fontWeight: "700", lineHeight: 19 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: "#262626" },
  cardTitle: { color: pin.text, fontSize: 17, fontWeight: "800" },
  cardText: { color: pin.muted, fontSize: 14, lineHeight: 19 },
  cardIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
});
