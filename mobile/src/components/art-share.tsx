import { Copy01Icon, GlobeIcon, Image01Icon, LockIcon, Share03Icon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import * as Sharing from "expo-sharing";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { UnionCircleIcon } from "@/components/custom-icons";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import type { ApiAuthor } from "@/api/types";
import { Clipboard } from "@/lib/optional-native";
import { cardById, cardFor } from "@/theme/cards";
import { pin } from "@/theme/pin";

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";
/** Cards are drawn at 360×450pt and saved at 1080×1350 (4:5, fits every feed and chat). */
const CW = 360;
const CH = 450;
const PREVIEW = 0.58;

export const profileLink = (handle: string) => `${WEB}/@${handle}`;
export const circleLink = (code: string) => `${WEB}/c/${code}`;

/* -------------------------------------------------------------- cards ---- */

const shade = "linear-gradient(to bottom, rgba(0,0,0,.35) 0%, rgba(0,0,0,.08) 35%, rgba(0,0,0,.15) 60%, rgba(0,0,0,.7) 100%)";

function Footer({ line, link }: { line: string; link: string }) {
  return (
    <View style={styles.footer}>
      <BrandMark size={22} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={styles.footerLine}>
          {line}
        </Text>
        <Text numberOfLines={1} style={styles.footerLink}>
          {link.replace(/^https?:\/\//, "")}
        </Text>
      </View>
    </View>
  );
}

export type SharePerson = ApiAuthor & { vibe?: string; pronouns?: string; profileCard?: string | null };

/** Someone's profile as a card: their art, their photo, their name. */
export function ProfileArtCard({ person }: { person: SharePerson }) {
  const card = cardById(person.profileCard) ?? cardFor({ id: person.id });
  return (
    <View style={styles.card}>
      <Image source={card.image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: shade }]} />
      <View style={styles.center}>
        <View>
          <View style={styles.bigRing}>
            <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={124} />
          </View>
          {person.vibe ? (
            <View style={styles.vibe}>
              <Text maxFontSizeMultiplier={1} style={{ fontSize: 24 }}>
                {person.vibe}
              </Text>
            </View>
          ) : null}
        </View>
        <Text numberOfLines={2} style={styles.bigName}>
          {person.displayName}
        </Text>
        <Text numberOfLines={1} style={styles.sub}>
          @{person.handle}
          {person.pronouns ? `  ·  ${person.pronouns}` : ""}
        </Text>
        {person.bio ? (
          <Text numberOfLines={2} style={styles.bio}>
            {person.bio}
          </Text>
        ) : null}
      </View>
      <Footer line="find me on forooms" link={profileLink(person.handle)} />
    </View>
  );
}

/** A circle invite as a card: its art, its name, who's in it. */
export function CircleArtCard({
  circle,
  code,
}: {
  circle: { id: string; name: string; visibility?: "private" | "public"; memberCount: number; members?: ApiAuthor[] };
  code: string;
}) {
  const faces = (circle.members ?? []).slice(0, 5);
  return (
    <View style={styles.card}>
      <Image source={cardFor({ id: circle.id }).image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: shade }]} />
      <View style={styles.chip}>
        <Icon icon={circle.visibility === "public" ? GlobeIcon : LockIcon} size={13} color="#FFFFFF" strokeWidth={2} />
        <Text style={styles.chipText}>{circle.visibility === "public" ? "public circle" : "private circle"}</Text>
      </View>
      <View style={styles.center}>
        <View style={styles.mark}>
          <Icon icon={UnionCircleIcon} size={46} color="#FFFFFF" strokeWidth={1.8} />
        </View>
        <Text style={styles.invited}>you&apos;re invited to</Text>
        <Text numberOfLines={3} style={styles.bigName}>
          {circle.name}
        </Text>
        <View style={styles.facesRow}>
          {faces.map((p, i) => (
            <View key={p.id} style={[styles.face, i > 0 && { marginLeft: -12 }]}>
              <PinAvatar name={p.displayName} color={p.avatarColor} url={p.avatarUrl} size={34} />
            </View>
          ))}
          <Text style={styles.sub}>
            {"  "}
            {circle.memberCount} {circle.memberCount === 1 ? "member" : "members"}
          </Text>
        </View>
      </View>
      <Footer line="come join us on forooms" link={circleLink(code)} />
    </View>
  );
}

/* -------------------------------------------------------------- sheet ---- */

/**
 * Share something as an art card: a preview, a big "share card + link"
 * (the image and the link together, so people see the art and can still tap
 * through), and the link on its own below.
 */
export function ArtShareSheet({
  visible,
  onClose,
  title,
  card,
  link,
  message,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** The full-size card (ProfileArtCard, CircleArtCard). */
  card: ReactNode;
  link: string;
  message: string;
}) {
  const toast = useToast();
  const ref = useRef<View>(null);
  const [busy, setBusy] = useState(false);

  async function shareCard() {
    if (!ref.current || busy) return;
    Haptics.selectionAsync().catch(() => undefined);
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: "jpg", quality: 0.92, width: 1080, height: 1350, result: "tmpfile" });
      if (process.env.EXPO_OS === "ios") {
        await Share.share({ url: uri, message: `${message}\n\n${link}` });
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "image/jpeg", dialogTitle: title });
      }
    } catch (e) {
      toast({ title: "Couldn't make the card", detail: errorText(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <PinSheet visible={visible} onClose={onClose} grabber round title={title}>
      {/* Drawn full size off-screen for the image; a scaled copy is the preview. */}
      <View pointerEvents="none" style={styles.offscreen}>
        <View ref={ref} collapsable={false}>
          {card}
        </View>
      </View>
      <View style={styles.previewBox}>
        <View style={styles.previewScale}>{card}</View>
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share the card with the link"
          disabled={busy}
          onPress={shareCard}
          style={({ pressed }) => [styles.primary, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
        >
          <Icon icon={Image01Icon} size={20} color="#FFFFFF" strokeWidth={1.9} />
          <Text style={styles.primaryText}>{busy ? "preparing…" : "share card + link"}</Text>
        </Pressable>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            onPress={() => Share.share({ message: `${message} ${link}`, url: link }).catch(() => undefined)}
            style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.8 }]}
          >
            <Icon icon={Share03Icon} size={17} color={pin.text} strokeWidth={1.9} />
            <Text style={styles.secondaryText}>just the link</Text>
          </Pressable>
          {Clipboard ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                Clipboard?.setStringAsync(link).catch(() => undefined);
                toast({ title: "Link copied", tone: "success" });
              }}
              style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.8 }]}
            >
              <Icon icon={Copy01Icon} size={17} color={pin.text} strokeWidth={1.9} />
              <Text style={styles.secondaryText}>copy link</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  card: { width: CW, height: CH, overflow: "hidden", padding: 22, justifyContent: "space-between", backgroundColor: "#121212" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  bigRing: { padding: 5, borderRadius: 72, backgroundColor: "rgba(255,255,255,0.85)" },
  vibe: { position: "absolute", right: 0, bottom: 4, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: 3, borderColor: "#FFFFFF" },
  bigName: { color: "#FFFFFF", fontSize: 32, fontFamily: "TitanOne", lineHeight: 38, textAlign: "center", marginTop: 8, textShadowColor: "rgba(0,0,0,0.35)", textShadowRadius: 10 },
  sub: { color: "rgba(255,255,255,0.9)", fontSize: 15, fontWeight: "700" },
  bio: { color: "rgba(255,255,255,0.85)", fontSize: 14, lineHeight: 19, textAlign: "center", paddingHorizontal: 10, marginTop: 4 },
  chip: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.35)", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)" },
  chipText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  mark: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.3)", borderWidth: 2, borderColor: "rgba(255,255,255,0.6)" },
  invited: { color: "rgba(255,255,255,0.85)", fontSize: 14, fontWeight: "700", marginTop: 10 },
  facesRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  face: { borderRadius: 19, borderWidth: 2, borderColor: "rgba(0,0,0,0.6)" },
  footer: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 14, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.25)" },
  footerLine: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  footerLink: { color: "#FFD3B0", fontSize: 12, fontWeight: "600" },

  offscreen: { position: "absolute", left: -10000, top: 0 },
  previewBox: { alignSelf: "center", width: CW * PREVIEW, height: CH * PREVIEW, borderRadius: 22, overflow: "hidden", marginTop: 4 },
  previewScale: { width: CW, height: CH, transform: [{ translateX: (-CW * (1 - PREVIEW)) / 2 }, { translateY: (-CH * (1 - PREVIEW)) / 2 }, { scale: PREVIEW }] },
  actions: { gap: 10, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 52, borderRadius: 26, backgroundColor: "#EC5800" },
  primaryText: { color: "#FFFFFF", fontSize: 17, fontFamily: "TitanOne", lineHeight: 22 },
  row: { flexDirection: "row", gap: 10 },
  secondary: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 46, borderRadius: 23, backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  secondaryText: { color: pin.text, fontSize: 15, fontWeight: "700" },
});
