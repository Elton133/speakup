import { Cancel01Icon, Copy01Icon, GlobeIcon, LockIcon, RefreshIcon, Share03Icon, UserAdd01Icon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActionSheetIOS, Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { ChoiceRow } from "@/components/choice-row";
import { CircleInviteSheet } from "@/components/invite-friends-sheet";
import { ArtShareSheet, CircleArtCard, circleLink } from "@/components/art-share";
import { cardFor } from "@/theme/cards";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import {
  useCircle,
  useCircleLink,
  useHandOverCircle,
  useLeaveCircle,
  useMuteCircle,
  useRemoveCircleMember,
  useResetCircleLink,
  useSetCircleRole,
  useUpdateCircle,
  type Circle,
} from "@/api/social";
import { pin } from "@/theme/pin";
import { FIELD_FILL, fieldInput } from "@/theme/field";
import { buttonLabel, sheetTitle, smallLabel } from "@/theme/type";

const ORANGE = "#EC5800";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";
type Member = NonNullable<Circle["members"]>[number];

/**
 * Circle settings: what it's called, who can find it, the invite link, the
 * people in it and their roles, and (at the bottom, on purpose) leaving or
 * deleting it.
 */
export default function CircleSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const circle = useCircle(id);
  const c = circle.data;
  const role = c?.viewerRole ?? null;
  const owner = role === "owner";
  const staff = owner || role === "admin";
  const link = useCircleLink(id, Boolean(role));
  const reset = useResetCircleLink(id);
  const update = useUpdateCircle(id);
  const setRole = useSetCircleRole(id);
  const remove = useRemoveCircleMember(id);
  const leave = useLeaveCircle(id, owner);
  const handOver = useHandOverCircle(id);
  const mute = useMuteCircle(id);
  const [name, setName] = useState<string | null>(null);
  const [about, setAbout] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);

  if (!c) return <View style={{ flex: 1, backgroundColor: pin.sheet }} />;

  const url = link.data ? `${WEB}/c/${link.data}` : "";
  const nameValue = name ?? c.name;
  const aboutValue = about ?? c.description;
  const dirty = nameValue.trim() !== c.name || aboutValue.trim() !== c.description;
  const members = (c.members ?? []).filter((m) => m.status === "active");

  function save() {
    update.mutate(
      { name: nameValue.trim(), description: aboutValue.trim() },
      {
        onSuccess: () => {
          setName(null);
          setAbout(null);
          toast({ title: "Saved", tone: "success" });
        },
        onError: (e) => toast({ title: "Couldn't save", detail: errorText(e), tone: "error" }),
      },
    );
  }

  function memberMenu(m: Member) {
    if (m.id === user?.id || m.role === "owner") return;
    const options: { label: string; run: () => void; destructive?: boolean }[] = [];
    if (owner) {
      options.push(
        m.role === "admin"
          ? { label: "Remove as admin", run: () => setRole.mutate({ userId: m.id, role: "member" }) }
          : { label: "Make admin", run: () => setRole.mutate({ userId: m.id, role: "admin" }) },
      );
    }
    if (owner) {
      options.push({
        label: "Make owner",
        run: () =>
          Alert.alert(
            `Make ${m.displayName} the owner?`,
            `“${c!.name}” becomes theirs: they can delete it and choose admins. You stay on as an admin and can leave whenever you like.`,
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Make owner",
                style: "destructive",
                onPress: () =>
                  handOver.mutate(m.id, {
                    onSuccess: () => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                      toast({ title: `${m.displayName.split(" ")[0]} owns the circle now`, detail: "You're an admin.", tone: "success" });
                    },
                    onError: (e) => toast({ title: "Couldn't hand it over", detail: errorText(e), tone: "error" }),
                  }),
              },
            ],
          ),
      });
    }
    if (owner || (role === "admin" && m.role === "member")) {
      options.push({
        label: "Remove from circle",
        destructive: true,
        run: () =>
          remove.mutate(m.id, { onError: (e) => toast({ title: "Couldn't remove them", detail: errorText(e), tone: "error" }) }),
      });
    }
    if (!options.length) return;
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: m.displayName,
          options: [...options.map((o) => o.label), "Cancel"],
          cancelButtonIndex: options.length,
          destructiveButtonIndex: options.findIndex((o) => o.destructive),
          userInterfaceStyle: "dark",
        },
        (i) => options[i]?.run(),
      );
    } else {
      Alert.alert(m.displayName, undefined, [
        ...options.map((o) => ({ text: o.label, style: o.destructive ? ("destructive" as const) : undefined, onPress: o.run })),
        { text: "Cancel", style: "cancel" as const },
      ]);
    }
  }

  return (
    // The scroll view is the sheet's root, with the header pinned inside it:
    // iOS then knows a drag in here scrolls the list rather than the sheet.
    <ScrollView
      style={{ flex: 1, backgroundColor: pin.sheet }}
      stickyHeaderIndices={[0]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
    >
      {/* A sheet over the circle: a bold title and a round close, as in the other sheets. */}
      <View style={styles.sheetHead}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => router.back()} style={styles.sheetClose}>
          <Icon icon={Cancel01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <View pointerEvents="none" style={styles.sheetTitleBox}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            circle settings
          </Text>
        </View>
      </View>
      <View style={styles.body}>
        {/* The circle itself, on its card. */}
        <View style={styles.hero}>
          <Image source={cardFor({ id: c.id }).image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.heroShade]} />
          <View style={styles.heroChip}>
            <Icon icon={c.visibility === "public" ? GlobeIcon : LockIcon} size={13} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.heroChipText}>{c.visibility === "public" ? "public" : "private"}</Text>
          </View>
          <Text numberOfLines={2} style={styles.heroName}>
            {c.name}
          </Text>
          <Text style={styles.heroMeta}>
            {members.length} {members.length === 1 ? "member" : "members"}
            {owner ? " · you started it" : staff ? " · you're an admin" : ""}
          </Text>
        </View>

        <Text style={styles.section}>about</Text>
        <View style={styles.card}>
          <TextInput
            value={nameValue}
            onChangeText={setName}
            editable={staff}
            maxLength={40}
            placeholder="circle name"
            placeholderTextColor={pin.muted}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            accessibilityLabel="Circle name"
            style={styles.nameInput}
          />
          <View style={styles.rule} />
          <TextInput
            value={aboutValue}
            onChangeText={setAbout}
            editable={staff}
            maxLength={160}
            multiline
            placeholder={staff ? "what's this circle about? (optional)" : "no description"}
            placeholderTextColor={pin.muted}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            accessibilityLabel="Circle description"
            style={styles.aboutInput}
          />
        </View>
        {staff && dirty ? (
          <Pressable accessibilityRole="button" disabled={update.isPending} onPress={save} style={({ pressed }) => [styles.save, pressed && { opacity: 0.85 }]}>
            <Text style={styles.saveText}>{update.isPending ? "saving…" : "save changes"}</Text>
          </Pressable>
        ) : null}

        <Text style={styles.section}>who can find it</Text>
        <View style={{ gap: 4 }}>
          {(["private", "public"] as const).map((v) => {
            const on = (c.visibility ?? "private") === v;
            return (
              <ChoiceRow
                key={v}
                icon={v === "private" ? LockIcon : GlobeIcon}
                title={v === "private" ? "private circle" : "public circle"}
                detail={v === "private" ? "invite or link only" : "anyone can find it and join"}
                selected={on}
                onPress={() => {
                  if (!staff || on) return;
                  Haptics.selectionAsync().catch(() => undefined);
                  update.mutate({ visibility: v }, { onError: (e) => toast({ title: "Couldn't change it", detail: errorText(e), tone: "error" }) });
                }}
              />
            );
          })}
        </View>

        <Text style={styles.section}>notifications</Text>
        <View style={[styles.card, styles.muteRow]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.muteTitle}>Mute this circle</Text>
            <Text style={styles.muteDetail}>No sounds or alerts. It still shows when there&apos;s something new.</Text>
          </View>
          <Switch
            accessibilityLabel="Mute this circle"
            value={Boolean(c.muted)}
            disabled={mute.isPending}
            onValueChange={(v) => {
              Haptics.selectionAsync().catch(() => undefined);
              mute.mutate(v, { onError: (e) => toast({ title: "Couldn't change that", detail: errorText(e), tone: "error" }) });
            }}
            trackColor={{ false: pin.fill, true: ORANGE }}
            thumbColor="#FFFFFF"
            ios_backgroundColor={pin.fill}
          />
        </View>

        <Text style={styles.section}>bring people in</Text>
        {staff || c.visibility === "public" ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              Haptics.selectionAsync().catch(() => undefined);
              setInviting(true);
            }}
            style={({ pressed }) => [styles.inviteBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          >
            <Icon icon={UserAdd01Icon} size={20} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.inviteBtnText}>invite friends</Text>
          </Pressable>
        ) : null}
        <View style={styles.linkCard}>
          <Text style={styles.linkLabel}>or share the link</Text>
          <Text numberOfLines={1} selectable style={styles.linkText}>
            {url ? url.replace(/^https?:\/\//, "") : "…"}
          </Text>
          <View style={styles.linkActions}>
            <LinkAction
              icon={Copy01Icon}
              label="copy"
              disabled={!url}
              onPress={async () => {
                await Clipboard.setStringAsync(url);
                toast({ title: "Link copied", tone: "success" });
              }}
            />
            <LinkAction
              icon={Share03Icon}
              label="share"
              disabled={!url}
              onPress={() => setSharingCard(true)}
            />
            {staff ? (
              <LinkAction
                icon={RefreshIcon}
                label="reset"
                onPress={() =>
                  Alert.alert("Reset the invite link?", "The old link will stop working. Anyone who already joined stays in.", [
                    { text: "Cancel", style: "cancel" },
                    { text: "Reset", style: "destructive", onPress: () => reset.mutate() },
                  ])
                }
              />
            ) : null}
          </View>
        </View>

        <Text style={styles.section}>people · {members.length}</Text>
        <View style={styles.card}>
          {members.map((m, i) => (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel={`${m.displayName}, ${m.role}`}
              onPress={() => (staff ? memberMenu(m) : router.push({ pathname: "/person/[id]", params: { id: m.id, layers: "2" } }))}
              style={({ pressed }) => [styles.memberRow, i > 0 && styles.memberRule, pressed && { opacity: 0.7 }]}
            >
              <PinAvatar name={m.displayName} color={m.avatarColor} url={m.avatarUrl} size={40} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.memberName}>
                  {m.displayName}
                  {m.id === user?.id ? " (you)" : ""}
                </Text>
                <Text numberOfLines={1} style={styles.memberHandle}>
                  @{m.handle}
                </Text>
              </View>
              {m.role !== "member" ? (
                <View style={[styles.rolePill, m.role === "owner" && { backgroundColor: ORANGE }]}>
                  <Text style={styles.roleText}>{m.role}</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
        {staff ? (
          <Text style={styles.hint}>
            {owner ? "Tap someone to make them an admin, hand them the circle, or remove them." : "Tap someone to remove them."}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            Alert.alert(owner ? `Delete “${c.name}” for everyone?` : `Leave “${c.name}”?`, owner ? "The chat and everything in it goes for everyone. This can't be undone." : undefined, [
              { text: "Cancel", style: "cancel" },
              {
                text: owner ? "Delete circle" : "Leave",
                style: "destructive",
                onPress: () =>
                  leave.mutate(undefined, {
                    onSuccess: () => router.dismissTo("/circles"),
                    onError: (e) => toast({ title: "Couldn't do that", detail: errorText(e), tone: "error" }),
                  }),
              },
            ])
          }
          style={styles.danger}
        >
          <Text style={styles.dangerText}>{owner ? "delete circle" : "leave circle"}</Text>
        </Pressable>
        {owner && members.length > 1 ? (
          <Text style={[styles.hint, { textAlign: "center", marginLeft: 0 }]}>Want to leave instead? Make someone else the owner first.</Text>
        ) : null}
      </View>
      <CircleInviteSheet circle={c} visible={inviting} onClose={() => setInviting(false)} />
      {link.data ? (
        <ArtShareSheet
          visible={sharingCard}
          onClose={() => setSharingCard(false)}
          title="invite to the circle"
          card={<CircleArtCard circle={{ ...c, members: members }} code={link.data} />}
          link={circleLink(link.data)}
          message={`Join my circle “${c.name}” on forooms`}
        />
      ) : null}
    </ScrollView>
  );
}

function LinkAction({ icon, label, onPress, disabled }: { icon: typeof Copy01Icon; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} invite link`} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.linkAction, pressed && { opacity: 0.75 }]}>
      <Icon icon={icon} size={17} color={pin.text} strokeWidth={1.9} />
      <Text style={styles.linkActionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The title shares the close button's row, so the two sit level.
  sheetHead: { flexDirection: "row", alignItems: "center", height: 42, marginTop: 24, marginBottom: 10, paddingHorizontal: 20, backgroundColor: pin.sheet },
  sheetTitleBox: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, justifyContent: "center" },
  sheetClose: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#262626", zIndex: 2 },
  sheetTitle: { ...sheetTitle, textAlign: "center" },
  body: { paddingHorizontal: 16, gap: 10 },
  section: { ...smallLabel, fontSize: 16, lineHeight: 21, marginTop: 18, marginLeft: 2 },
  hero: { height: 150, borderRadius: 26, borderCurve: "continuous", overflow: "hidden", padding: 16, justifyContent: "flex-end", marginTop: 4 },
  heroShade: { experimental_backgroundImage: "linear-gradient(to bottom, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.7) 100%)" },
  heroChip: { position: "absolute", top: 12, left: 12, flexDirection: "row", alignItems: "center", gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.4)" },
  heroChipText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  heroName: { color: "#FFFFFF", fontSize: 26, fontFamily: "TitanOne", lineHeight: 32 },
  heroMeta: { color: "rgba(255,255,255,0.8)", fontSize: 13, fontWeight: "600", marginTop: 2 },
  inviteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 50, borderRadius: 25, backgroundColor: ORANGE },
  inviteBtnText: buttonLabel,
  linkCard: { gap: 10, padding: 14, borderRadius: 18, borderCurve: "continuous", backgroundColor: FIELD_FILL },
  linkLabel: { color: pin.muted, fontSize: 13, fontWeight: "600" },
  linkActions: { flexDirection: "row", gap: 8 },
  linkAction: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 40, borderRadius: 20, backgroundColor: "#1C1C1C" },
  linkActionText: { color: pin.text, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  card: { borderRadius: 18, borderCurve: "continuous", backgroundColor: FIELD_FILL, overflow: "hidden" },
  nameInput: { ...fieldInput, minHeight: 50, paddingHorizontal: 16 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: "#262626", marginLeft: 16 },
  aboutInput: { ...fieldInput, minHeight: 90, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, textAlignVertical: "top" },
  save: { height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  saveText: buttonLabel,
  linkText: { color: pin.text, fontSize: 16, fontWeight: "600" },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  memberRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#262626" },
  memberName: { color: pin.text, fontSize: 16, fontWeight: "700" },
  memberHandle: { color: pin.muted, fontSize: 13 },
  rolePill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, backgroundColor: "#262626" },
  roleText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  hint: { color: pin.muted, fontSize: 13, marginLeft: 6 },
  muteRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  muteTitle: { color: pin.text, fontSize: 16, fontWeight: "700" },
  muteDetail: { color: pin.muted, fontSize: 13 },
  danger: { marginTop: 30, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#5A2A22" },
  dangerText: { ...buttonLabel, color: "#FF6B5B" },
});
