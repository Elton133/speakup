import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  BookOpen01Icon,
  Bookmark02Icon,
  CheckmarkBadge01Icon,
  Globe02Icon,
  LaptopPhoneSyncIcon,
  LegalDocument01Icon,
  LockPasswordIcon,
  Logout03Icon,
  Logout01Icon,
  Megaphone01Icon,
  Notification01Icon,
  PencilEdit02Icon,
  SecurityLockIcon,
  Shield01Icon,
  UserBlock01Icon,
  VolumeMute02Icon,
} from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import type { ReactNode } from "react";
import * as WebBrowser from "expo-web-browser";
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { deleteAccount } from "@/api/account";
import { changePassword, sendPasswordCode, signOutEverywhere, signOutOtherDevices } from "@/api/controls";
import { errorText, useToast } from "@/components/toast";
import { PinSheet } from "@/components/pin-sheet";
import { field } from "@/theme/field";
import { BUTTON_HEIGHT, buttonLabel, hint } from "@/theme/type";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar } from "@/components/pin-ui";
import { Icon } from "@/components/icon";
import { goBack } from "@/lib/navigation";
import { coverOf } from "@/theme/cards";
import { useAuth } from "@/auth/auth-context";
import { ageGroupLabel, ageGroupProtections, ageGroupRange, DEV_AGE_PREVIEW } from "@/api/ages";
import { DevAgePreview } from "@/components/kids/dev-age-preview";
import { ArtShareSheet, ProfileArtCard, profileLink } from "@/components/art-share";
import { useState } from "react";
import { pin } from "@/theme/pin";

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

function open(path: string) {
  WebBrowser.openBrowserAsync(`${WEB}${path}`, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
  }).catch(() => undefined);
}

/** "Your account": identity card, then settings, login and support groups. */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const toast = useToast();
  const [sharingProfile, setSharingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  function confirmSignOutOthers() {
    Alert.alert("Sign out other devices?", "Every other phone, tablet and browser signed in to your account is signed out. You stay signed in here.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out others",
        style: "destructive",
        onPress: () =>
          signOutOtherDevices()
            .then(({ revoked }) =>
              toast({
                title: revoked ? `Signed out ${revoked} other ${revoked === 1 ? "device" : "devices"}` : "No other devices were signed in",
                tone: "success",
              }),
            )
            .catch((err) => toast({ title: "Couldn't sign them out", detail: errorText(err), tone: "error" })),
      },
    ]);
  }

  function confirmSignOutEverywhere() {
    Alert.alert("Sign out everywhere?", "Every device signed in to your account is signed out, this one too.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out everywhere",
        style: "destructive",
        onPress: () =>
          signOutEverywhere()
            .then(() => signOut())
            .catch((err) => toast({ title: "Couldn't sign out everywhere", detail: errorText(err), tone: "error" })),
      },
    ]);
  }

  function confirmDelete() {
    Alert.alert(
      "Delete your account?",
      "Your profile and posts are removed and you'll be signed out everywhere. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            deleteAccount()
              .then(() => signOut())
              .catch((err) => Alert.alert("Couldn't delete your account", errorText(err))),
        },
      ],
    );
  }

  function confirmLogOut() {
    Alert.alert("Log out of Forooms?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: () => signOut() },
    ]);
  }


  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 }}>
        <View style={styles.bar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
            <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={2} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            your account
          </Text>
          <View style={{ width: 42 }} />
        </View>

        {user ? (
          <View style={styles.card}>
            {/* Your card, your photo on its edge, as on your profile. */}
            <View style={styles.banner}>
              <Image source={coverOf({ id: user?.id ?? "me", profileCard: user?.profileCard, coverUrl: user?.coverUrl })} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
            </View>
            <View style={styles.identity}>
              <View style={styles.avatarRing}>
                <PinAvatar name={user.displayName} color={user.avatarColor} url={user.avatarUrl} size={68} />
              </View>
              <Text numberOfLines={1} style={styles.name}>
                {user.displayName}
                {user.vibe ? ` ${user.vibe}` : ""}
              </Text>
              <Text numberOfLines={1} style={styles.handle}>
                @{user.handle}
                {user.pronouns ? `  ·  ${user.pronouns}` : ""}
              </Text>
            </View>
            <View style={styles.cardButtons}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/member/[id]", params: { id: user.id } })}
                style={({ pressed }) => [styles.white, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.whiteText}>view profile</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSharingProfile(true)}
                style={({ pressed }) => [styles.dark, pressed && { opacity: 0.8 }]}
              >
                <Text style={styles.darkText}>share</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {user?.ageGroup ? (
          <>
            <Text style={styles.section}>your space</Text>
            <View style={styles.space}>
              <View style={styles.spaceTop}>
                <View style={[styles.badge, user.ageGroup === "teens" && styles.badgeTeen]}>
                  <Text style={[styles.badgeLabel, user.ageGroup === "teens" && { color: "#FFFFFF" }]}>{ageGroupLabel[user.ageGroup]}</Text>
                </View>
                <Text style={styles.spaceRange}>{ageGroupRange[user.ageGroup]}</Text>
              </View>
              {user.ageGroup === "teens" ? <Text style={styles.spaceNote}>These are on by default to keep your space safe while you are under 18.</Text> : null}
              <View style={{ gap: 10 }}>
                {ageGroupProtections[user.ageGroup].map((line) => (
                  <View key={line} style={styles.spaceRow}>
                    <View style={styles.dot} />
                    <Text style={styles.spaceText}>{line}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}
        {DEV_AGE_PREVIEW ? (
          <>
            <Text style={styles.section}>preview as</Text>
            <DevAgePreview />
          </>
        ) : null}

        <Text style={styles.section}>settings</Text>
        <Group>
          <Row icon={PencilEdit02Icon} label="edit profile" onPress={() => router.push("/edit-profile")} />
          <Row icon={Bookmark02Icon} label="saved posts" onPress={() => router.push("/saved")} />
          <Row icon={Notification01Icon} label="notifications" onPress={() => router.push("/notification-settings")} />
          <Row icon={Shield01Icon} label="privacy and safety" onPress={() => router.push("/safety")} />
          <Row icon={UserBlock01Icon} label="blocked people" onPress={() => router.push("/blocked-members")} />
          <Row icon={VolumeMute02Icon} label="muted topics" onPress={() => router.push("/muted-topics")} />
          <Row icon={CheckmarkBadge01Icon} label="account standing" onPress={() => router.push("/account-standing")} last />
        </Group>

        <Text style={styles.section}>sign-in & security</Text>
        <Group>
          <Row icon={LockPasswordIcon} label={user?.hasPassword === false ? "set a password" : "change password"} onPress={() => setChangingPassword(true)} />
          <Row icon={LaptopPhoneSyncIcon} label="sign out other devices" onPress={confirmSignOutOthers} />
          <Row icon={Logout03Icon} label="sign out everywhere" onPress={confirmSignOutEverywhere} last />
        </Group>

        <Text style={styles.section}>help & legal</Text>
        <Group>
          <Row icon={Megaphone01Icon} label="community guidelines" external onPress={() => open("/community-guidelines")} />
          <Row icon={LegalDocument01Icon} label="terms of service" external onPress={() => open("/terms")} />
          <Row icon={SecurityLockIcon} label="privacy policy" external onPress={() => open("/privacy")} last />
        </Group>

        {/* Features from the SpeakUp days, kept for the people who still use them. */}
        <Text style={styles.section}>extras</Text>
        <Group>
          <Row
            icon={BookOpen01Icon}
           
            label="bible reader"
            onPress={() => router.push({ pathname: "/scripture/[book]/[chapter]", params: { book: "John", chapter: "1" } })}
          />
          <Row icon={Globe02Icon} label="beyond the walls" onPress={() => router.push("/beyond-walls")} />
          <Row icon={Megaphone01Icon} label="outreach" onPress={() => router.push("/outreach")} last />
        </Group>

        <View style={styles.exit}>
          <Pressable accessibilityRole="button" onPress={confirmLogOut} style={({ pressed }) => [styles.logout, pressed && { opacity: 0.8 }]}>
            <Icon icon={Logout01Icon} size={19} color={pin.text} strokeWidth={1.9} />
            <Text style={styles.logoutText}>log out</Text>
          </Pressable>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={confirmDelete} style={styles.delete}>
            <Text style={styles.deleteText}>delete account</Text>
          </Pressable>
        </View>
      </ScrollView>
      <PasswordSheet visible={changingPassword} hasPassword={user?.hasPassword !== false} onClose={() => setChangingPassword(false)} />
      {user ? (
        <ArtShareSheet
          visible={sharingProfile}
          onClose={() => setSharingProfile(false)}
          title="share your profile"
          card={<ProfileArtCard person={user} />}
          link={profileLink(user.handle)}
          message="Find me on forooms"
        />
      ) : null}
    </View>
  );
}

/**
 * Change (or, for accounts made with Apple, Google or a code, set) the
 * password. Same rule as sign-up: at least 12 characters. Other devices are
 * signed out; this one stays in.
 */
function PasswordSheet({ visible, hasPassword, onClose }: { visible: boolean; hasPassword: boolean; onClose: () => void }) {
  const toast = useToast();
  const { refreshUser } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  // No password yet: a code emailed to you proves it's you first.
  const [code, setCode] = useState("");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function close() {
    setCurrent("");
    setNext("");
    setAgain("");
    setCode("");
    setCodeSentTo(null);
    setProblem(null);
    onClose();
  }

  async function save() {
    if (hasPassword && !current) return setProblem("Enter your current password.");
    if (!hasPassword && !codeSentTo) return setProblem("Get a code by email first.");
    if (!hasPassword && !/^\d{6}$/.test(code.trim())) return setProblem("Enter the 6-digit code from the email.");
    if (next.length < 12) return setProblem("Your new password needs at least 12 characters.");
    if (next !== again) return setProblem("The two new passwords don't match.");
    setBusy(true);
    setProblem(null);
    try {
      await changePassword(hasPassword ? { current, next } : { next, code: code.trim() });
      if (!hasPassword) await refreshUser().catch(() => undefined);
      toast({ title: hasPassword ? "Password changed" : "Password set", detail: "Other devices were signed out.", tone: "success" });
      close();
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function emailCode() {
    setSending(true);
    setProblem(null);
    try {
      const { to } = await sendPasswordCode();
      setCodeSentTo(to);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setSending(false);
    }
  }

  const input = {
    secureTextEntry: true,
    autoCapitalize: "none" as const,
    autoCorrect: false,
    keyboardAppearance: "dark" as const,
    selectionColor: "#EC5800",
    placeholderTextColor: pin.muted,
    style: field,
  };
  return (
    <PinSheet visible={visible} onClose={close} title={hasPassword ? "change password" : "set a password"}>
      <View style={styles.form}>
        {hasPassword ? (
          <TextInput {...input} value={current} onChangeText={setCurrent} placeholder="current password" textContentType="password" autoComplete="current-password" accessibilityLabel="Current password" />
        ) : (
          <>
            <Text style={hint}>You sign in with Apple, Google or a code. A password lets you sign in with your handle too. First, we&apos;ll email you a code to make sure it&apos;s you.</Text>
            {codeSentTo ? (
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder={`code sent to ${codeSentTo}`}
                placeholderTextColor={pin.muted}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={6}
                keyboardAppearance="dark"
                selectionColor="#EC5800"
                accessibilityLabel="Code from the email"
                style={field}
              />
            ) : null}
            <Pressable accessibilityRole="button" disabled={sending} onPress={emailCode} style={({ pressed }) => [styles.codeButton, (pressed || sending) && { opacity: 0.7 }]}>
              <Text style={[buttonLabel, { color: pin.text, fontSize: 14, lineHeight: 18 }]}>{sending ? "sending…" : codeSentTo ? "send another code" : "email me a code"}</Text>
            </Pressable>
          </>
        )}
        <TextInput {...input} value={next} onChangeText={setNext} placeholder="new password (12+ characters)" textContentType="newPassword" autoComplete="new-password" accessibilityLabel="New password" />
        <TextInput {...input} value={again} onChangeText={setAgain} placeholder="new password again" textContentType="newPassword" autoComplete="new-password" accessibilityLabel="New password again" onSubmitEditing={save} />
        {problem ? <Text style={[hint, { color: "#FF6B5B" }]}>{problem}</Text> : <Text style={hint}>Other devices signed in to your account will be signed out.</Text>}
        <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={({ pressed }) => [styles.save, (pressed || busy) && { opacity: 0.8 }]}>
          <Text style={buttonLabel}>{busy ? "saving…" : hasPassword ? "change password" : "set password"}</Text>
        </Pressable>
      </View>
    </PinSheet>
  );
}

/** A rounded group of rows. */
function Group({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

/** One setting: a coloured icon tile, the label, and a chevron (or an outward arrow for the website). */
function Row({
  icon,
  label,
  onPress,
  external,
  last,
}: {
  icon: typeof PencilEdit02Icon;
  label: string;
  onPress: () => void;
  external?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable accessibilityRole={external ? "link" : "button"} accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.row, !last && styles.rowRule, pressed && { backgroundColor: "#181818" }]}>
      <View style={styles.rowIcon}>
        <Icon icon={icon} size={18} color={pin.muted} strokeWidth={1.9} />
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
      <Icon icon={external ? ArrowUpRight01Icon : ArrowRight01Icon} size={18} color={pin.muted} strokeWidth={1.9} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  title: { color: pin.text, fontSize: 19, fontFamily: "TitanOne", lineHeight: 25 },
  card: { marginHorizontal: 16, marginTop: 16, paddingBottom: 14, borderRadius: 28, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#121212" },
  banner: { height: 96 },
  identity: { alignItems: "center", marginTop: -38, gap: 2 },
  avatarRing: { padding: 4, borderRadius: 40, backgroundColor: "#121212" },
  name: { color: pin.text, fontSize: 22, fontFamily: "TitanOne", lineHeight: 28, marginTop: 4, paddingHorizontal: 16 },
  handle: { color: pin.muted, fontSize: 14 },
  cardButtons: { flexDirection: "row", gap: 8, paddingHorizontal: 14, marginTop: 14 },
  white: { flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  whiteText: { color: "#000000", fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },
  dark: { flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#1C1C1C", borderWidth: 1, borderColor: "#262626" },
  darkText: { color: pin.text, fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },
  section: { color: pin.text, fontSize: 18, fontFamily: "TitanOne", lineHeight: 23, paddingHorizontal: 18, paddingTop: 26, paddingBottom: 10 },
  group: { marginHorizontal: 16, borderRadius: 22, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#121212" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14 },
  rowRule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#262626" },
  rowIcon: { width: 34, height: 34, borderRadius: 11, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: "#1C1C1C" },
  rowLabel: { flex: 1, color: pin.text, fontSize: 16, fontWeight: "600" },
  exit: { alignItems: "center", gap: 16, marginTop: 30, paddingHorizontal: 16 },
  logout: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 50, borderRadius: 25, backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  logoutText: { color: pin.text, fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },
  delete: { paddingVertical: 4 },
  form: { gap: 10, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16 },
  save: { height: BUTTON_HEIGHT, borderRadius: BUTTON_HEIGHT / 2, alignItems: "center", justifyContent: "center", backgroundColor: "#EC5800", marginTop: 6 },
  codeButton: { alignSelf: "flex-start", height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: "center", backgroundColor: "#1C1C1C" },
  deleteText: { color: "#FF5A4E", fontSize: 14, fontWeight: "700" },
  space: {
    marginHorizontal: 16,
    padding: 16,
    gap: 14,
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: "#121212",
  },
  spaceTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: pin.fill,
  },
  badgeTeen: { backgroundColor: "#EC5800" },
  badgeLabel: { color: pin.text, fontSize: 14, fontWeight: "600" },
  spaceRange: { color: pin.muted, fontSize: 15 },
  spaceNote: { color: pin.muted, fontSize: 14, lineHeight: 20 },
  spaceRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: "#EC5800" },
  spaceText: { flex: 1, color: pin.text, fontSize: 15, lineHeight: 21 },
});
