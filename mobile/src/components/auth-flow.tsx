import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  GoogleIcon,
  UserIcon,
  ViewIcon,
  EyeClosedIcon,
} from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInLeft,
  SlideInRight,
  SlideOutLeft,
  SlideOutRight,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Image } from "expo-image";
import { AppText as Text } from "@/components/app-text";
import { AppTextInput } from "@/components/app-text-input";
import { Icon } from "@/components/icon";
import { ListSheet } from "@/components/option-sheet";
import { errorText } from "@/components/toast";
import { useAuth, type CodeChannel } from "@/auth/auth-context";
import * as AppleAuthentication from "expo-apple-authentication";
import { appleSignIn, googleSignIn, isAppleAvailable, isGoogleConfigured } from "@/auth/providers";
import { api } from "@/lib/api-client";
import { EASE_OUT } from "@/theme/motion";
import { pin } from "@/theme/pin";

/**
 * Logging in and signing up, the way TikTok does it (and the same flow as the
 * website): pick a way in, enter a Ghana phone number or an email, confirm
 * with a 6-digit code (or a password), and new people finish with a name and
 * @username.
 */

export type AuthMode = "login" | "signup";
type Step = "choose" | "form" | "code" | "profile";
const ORDER: Record<Step, number> = { choose: 0, form: 1, code: 2, profile: 3 };

const ORANGE = "#EC5800";
const FIELD = "#161616";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const THIS_YEAR = new Date().getFullYear();
const MONTH_OPTIONS = MONTHS.map((label, i) => ({ key: String(i + 1), label }));
const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({ key: String(i + 1), label: String(i + 1) }));
const YEAR_OPTIONS = Array.from({ length: 100 }, (_, i) => ({ key: String(THIS_YEAR - 4 - i), label: String(THIS_YEAR - 4 - i) }));

/** "0241234567", "24 123 4567", "+233…" → "+233241234567", or null. */
function ghanaPhone(input: string) {
  let d = input.replace(/[\s\-().]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("233")) d = d.slice(3);
  else if (d.startsWith("0")) d = d.slice(1);
  return /^[25]\d{8}$/.test(d) ? `+233${d}` : null;
}
const showPhone = (e164: string) => {
  const n = e164.replace(/^\+233/, "0");
  return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
};
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export function AuthFlow({ initialMode }: { initialMode: AuthMode }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const auth = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [step, setStep] = useState<Step>("choose");
  const [dir, setDir] = useState(1);
  // Phone is off for now, both ways (the server refuses phone sign-ups).
  // Logging in is by email or username; the server still accepts a phone
  // number typed there, so existing phone accounts aren't locked out.
  const [tab, setTab] = useState<"phone" | "email">("email");
  // Log-in codes are off on the server for now, so the password comes first.
  const [usePassword, setUsePassword] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [birth, setBirth] = useState({ m: "", d: "", y: "" });
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [typedHandle, setTypedHandle] = useState("");
  // Until they type or pick their own, the username is the best suggestion
  // for their name (suggestions are already checked as free).
  const [handleEdited, setHandleEdited] = useState(false);
  const names = useHandleSuggestions(displayName, handleEdited ? typedHandle : "");
  const handle = handleEdited ? typedHandle : (names.suggestions[0] ?? "");
  const setHandle = setTypedHandle;
  const [parentEmail, setParentEmail] = useState("");
  const [sentTo, setSentTo] = useState<{ channel: CodeChannel; to: string } | null>(null);
  const [resendAt, setResendAt] = useState(0);

  const birthDate = birth.y && birth.m && birth.d ? `${birth.y}-${birth.m.padStart(2, "0")}-${birth.d.padStart(2, "0")}` : "";
  const validBirth = birthDate !== "" && new Date(`${birthDate}T00:00:00Z`).toISOString().slice(0, 10) === birthDate;
  // Same conservative rule as the server: assume the younger age.
  const isKid = birth.y !== "" && THIS_YEAR - Number(birth.y) - 1 < 13;

  function go(next: Step) {
    setError(null);
    setDir(ORDER[next] >= ORDER[step] ? 1 : -1);
    setStep(next);
  }
  function switchMode(next: AuthMode) {
    setDir(1);
    setMode(next);
    setTab("email");
    setUsePassword(false);
    setPassword("");
    setError(null);
    setStep("choose");
  }
  function back() {
    if (step === "choose") return router.canGoBack() ? router.back() : router.replace("/welcome");
    go(step === "code" ? "form" : step === "profile" ? "code" : "choose");
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const done = () => router.replace("/");

  async function send(channel: CodeChannel, to: string) {
    const r = await auth.sendCode(channel, to);
    setSentTo({ channel, to });
    if (r.ticket) {
      // Codes are switched off for now: straight on to the profile.
      setTicket(r.ticket);
      go("profile");
      return;
    }
    setResendAt(Date.now() + r.resendIn * 1000);
    setCode("");
    go("code");
  }

  /* ------------------------------------------------------------ steps ---- */

  const phoneE164 = ghanaPhone(phone);
  const signupEmail = mode === "signup" && tab === "email";
  const formReady =
    mode === "login"
      ? tab === "phone"
        ? Boolean(phoneE164) && (!usePassword || password.length > 0)
        : identifier.trim().length > 0 && password.length > 0
      : (signupEmail ? isEmail(email) : Boolean(phoneE164)) && password.length >= 12;

  function submitForm() {
    if (!formReady || busy) return;
    void run(async () => {
      if (mode === "login" && tab === "phone" && usePassword) {
        await auth.signIn(phoneE164!, password);
        return done();
      }
      if (mode === "login" && tab === "email") {
        await auth.signIn(identifier.trim(), password);
        return done();
      }
      if (signupEmail) return send("email", email.trim().toLowerCase());
      return send("sms", phoneE164!);
    });
  }

  function submitCode(value = code) {
    if (value.length !== 6 || busy || !sentTo) return;
    void run(async () => {
      const r = await auth.verifyCode(sentTo.channel, sentTo.to, value);
      if ("signedIn" in r) return done();
      setTicket(r.ticket);
      go("profile");
    });
  }

  const profileReady =
    displayName.trim().length > 0 &&
    handle.length >= 3 &&
    /^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/.test(handle) &&
    (!handleEdited || names.available !== false) &&
    validBirth &&
    (!isKid || isEmail(parentEmail));

  function submitProfile() {
    if (!profileReady || busy) return;
    void run(async () => {
      await auth.completeSignup({
        ticket,
        displayName: displayName.trim(),
        handle,
        birthDate,
        ...(isKid ? { parentEmail: parentEmail.trim() } : {}),
        ...(password ? { password } : {}),
      });
      done();
    });
  }

  // Built once per direction, not on every render.
  const entering = useMemo(() => (reduced ? undefined : (dir > 0 ? SlideInRight : SlideInLeft).duration(260).easing(EASE_OUT)), [dir, reduced]);
  const exiting = useMemo(() => (reduced ? undefined : (dir > 0 ? SlideOutLeft : SlideOutRight).duration(220).easing(EASE_OUT)), [dir, reduced]);

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg, paddingTop: insets.top }}>
      {step === "choose" ? <ChooseArt height={insets.top + 300} /> : null}
      <View style={styles.topbar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={10} style={styles.back}>
          <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
      </View>

      <View style={{ flex: 1, overflow: "hidden" }}>
        <Animated.View key={`${mode}:${step}`} entering={entering} exiting={exiting} style={StyleSheet.absoluteFill}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 32, gap: 12 }}
          >
            {step === "choose" ? (
              <>
                {/* Room for the photo behind; the title lands where it fades. */}
                <View style={{ height: 170 }} />
                <Text maxFontSizeMultiplier={1.3} style={styles.title}>
                  {mode === "login" ? "log in to " : "sign up for "}
                  <Text style={[styles.brand, { color: ORANGE }]}>forooms</Text>
                </Text>
                <Option icon={UserIcon} label={mode === "signup" ? "Use email" : "Use email or username"} onPress={() => go("form")} />
                <Providers onError={setError} onDone={done} />
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Text style={styles.legal}>
                  By continuing, you agree to our{" "}
                  <Text style={styles.legalLink} onPress={() => WebBrowser.openBrowserAsync(`${WEB}/terms`).catch(() => undefined)}>
                    Terms
                  </Text>{" "}
                  and acknowledge that you have read our{" "}
                  <Text style={styles.legalLink} onPress={() => WebBrowser.openBrowserAsync(`${WEB}/privacy`).catch(() => undefined)}>
                    Privacy Policy
                  </Text>
                  .
                </Text>
              </>
            ) : null}

            {step === "form" ? (
              <>
                <Text maxFontSizeMultiplier={1.3} style={styles.title}>{mode === "login" ? "log in" : "sign up"}</Text>
                {mode === "login" ? null : (
                  <Text style={styles.label}>
                    {signupEmail ? "Enter your email" : "Enter your phone number"} <Text style={{ color: "#FF4060" }}>*</Text>
                  </Text>
                )}

                {tab === "phone" ? (
                  <>
                    <PhoneField value={phone} onChange={setPhone} onSubmit={submitForm} />
                    {mode === "login" && usePassword ? <PasswordField value={password} onChange={setPassword} onSubmit={submitForm} /> : null}
                    {mode === "signup" ? (
                      <>
                        <PasswordField value={password} onChange={setPassword} newPassword onSubmit={submitForm} />
                        <Text style={styles.hint}>At least 12 characters. You&apos;ll use it to log in.</Text>
                      </>
                    ) : null}
                    <LinkText
                      onPress={() => {
                        setError(null);
                        if (mode === "login") setUsePassword((u) => !u);
                        else setTab("email");
                      }}
                    >
                      {mode === "login" ? (usePassword ? "Use a code instead" : "Use password") : "Use email"}
                    </LinkText>
                  </>
                ) : mode === "login" ? (
                  <>
                    <Field value={identifier} onChangeText={setIdentifier} placeholder="Email or username" autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="username" />
                    <PasswordField value={password} onChange={setPassword} onSubmit={submitForm} />
                    <LinkText
                      center
                      onPress={() => {
                        if (!isEmail(identifier)) return setError("Enter your email above, and we'll send you a code to log in.");
                        void run(() => send("email", identifier.trim().toLowerCase()));
                      }}
                    >
                      Forgot password? Log in with a code
                    </LinkText>
                  </>
                ) : (
                  <>
                    <Field value={email} onChangeText={setEmail} placeholder="Email address" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" />
                    <PasswordField value={password} onChange={setPassword} newPassword onSubmit={submitForm} />
                    <Text style={styles.hint}>At least 12 characters.</Text>
                    <Text style={styles.hint}>Signing up with a phone number isn&apos;t available yet.</Text>
                  </>
                )}

                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Submit
                  label={mode === "signup" ? "Next" : !usePassword && tab === "phone" ? "Send code" : "Log in"}
                  enabled={formReady}
                  busy={busy}
                  onPress={submitForm}
                />
              </>
            ) : null}

            {step === "code" && sentTo ? (
              <>
                <Text maxFontSizeMultiplier={1.3} style={styles.title}>enter your 6-digit code</Text>
                <Text style={[styles.hint, { textAlign: "center", marginLeft: 0 }]}>
                  Your code was sent to{" "}
                  <Text style={{ color: pin.text, fontWeight: "600" }}>{sentTo.channel === "sms" ? showPhone(sentTo.to) : sentTo.to}</Text>
                </Text>
                <CodeField
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    if (v.length === 6) submitCode(v);
                  }}
                />
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Resend at={resendAt} busy={busy} onResend={() => run(() => send(sentTo.channel, sentTo.to))} />
                <Submit label="Next" enabled={code.length === 6} busy={busy} onPress={() => submitCode()} />
              </>
            ) : null}

            {step === "profile" ? (
              <>
                <Text maxFontSizeMultiplier={1.3} style={styles.title}>create your profile</Text>
                <Text style={styles.label}>What&apos;s your name?</Text>
                <Field value={displayName} onChangeText={setDisplayName} placeholder="Your name" maxLength={40} textContentType="name" autoComplete="name" />
                <Text style={styles.label}>Username</Text>
                <View style={[styles.field, { flexDirection: "row", alignItems: "center" }]}>
                  <Text style={{ color: pin.muted, fontSize: 17 }}>@</Text>
                  <AppTextInput
                    value={handle}
                    onChangeText={(v) => {
                      setHandleEdited(true);
                      setHandle(v.replace(/^@/, "").replace(/\s/g, ""));
                    }}
                    placeholder="username"
                    placeholderTextColor="#8B8B8B"
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={24}
                    keyboardAppearance="dark"
                    selectionColor={ORANGE}
                    style={styles.input}
                  />
                </View>
                <HandleStatus handle={handle} available={handleEdited ? names.available : names.suggestions.length ? true : undefined} checking={names.checking} />
                {names.suggestions.length ? (
                  <View style={styles.suggestions}>
                    {names.suggestions.map((s) => (
                      <Pressable
                        key={s}
                        accessibilityRole="button"
                        accessibilityLabel={`Use @${s}`}
                        onPress={() => {
                          setHandleEdited(true);
                          setHandle(s);
                        }}
                        style={({ pressed }) => [styles.suggestion, s === handle && styles.suggestionOn, pressed && { opacity: 0.7 }]}
                      >
                        <Text style={[styles.suggestionLabel, s === handle && { color: "#FFFFFF" }]}>@{s}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                <Text style={styles.label}>
                  When&apos;s your birthday? <Text style={{ color: "#FF4060" }}>*</Text>
                </Text>
                <Birthday value={birth} onChange={setBirth} />
                <Text style={styles.hint}>Your birthday won&apos;t be shown publicly.</Text>
                {isKid ? (
                  <>
                    <Text style={styles.label}>
                      A parent or guardian&apos;s email <Text style={{ color: "#FF4060" }}>*</Text>
                    </Text>
                    <Field value={parentEmail} onChangeText={setParentEmail} placeholder="parent@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
                    <Text style={styles.hint}>We&apos;ll ask them to say yes before anything opens.</Text>
                  </>
                ) : null}
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Submit label="Sign up" enabled={profileReady} busy={busy} onPress={submitProfile} />
              </>
            ) : null}
          </ScrollView>
        </Animated.View>
      </View>

      <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Text maxFontSizeMultiplier={1.3} style={{ color: "#A3A3A3", fontSize: 15 }}>
          {mode === "login" ? "Don't have an account? " : "Already have an account? "}
          <Text
            accessibilityRole="link"
            style={styles.footLink}
            onPress={() => switchMode(mode === "login" ? "signup" : "login")}
          >
            {mode === "login" ? "sign up" : "log in"}
          </Text>
        </Text>
      </View>
    </View>
  );
}

/* ------------------------------------------------------- usernames ---- */

/**
 * Usernames built from the name as it's typed, and whether the current one
 * is free. Asked a moment after typing stops, not on every keystroke.
 */
function useHandleSuggestions(name: string, handle: string) {
  const [state, setState] = useState<{ suggestions: string[]; available?: boolean; checking: boolean }>({ suggestions: [], checking: false });
  useEffect(() => {
    const n = name.trim();
    const h = handle.trim();
    if (!n && h.length < 3) return;
    let live = true;
    const timer = setTimeout(() => {
      setState((s) => ({ ...s, checking: true }));
      api<{ suggestions: string[]; available?: boolean }>("/auth/handles", { skipAuth: true, params: { name: n || undefined, handle: h.length >= 3 ? h : undefined } })
        .then((r) => live && setState((s) => ({ suggestions: r.suggestions.length ? r.suggestions : s.suggestions, available: r.available, checking: false })))
        .catch(() => live && setState((s) => ({ ...s, checking: false })));
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [name, handle]);
  return state;
}

/** One quiet line under the username: free, taken, or the rules. */
function HandleStatus({ handle, available, checking }: { handle: string; available?: boolean; checking: boolean }) {
  if (handle.length >= 3 && !checking && available === true) {
    return <Text style={[styles.hint, { color: "#5BD38A" }]}>@{handle} is yours if you want it.</Text>;
  }
  if (handle.length >= 3 && !checking && available === false) {
    return <Text style={[styles.hint, { color: "#FF8A9A" }]}>That one&apos;s taken. Try one of these:</Text>;
  }
  return <Text style={styles.hint}>Letters, numbers and underscores. You can change it later.</Text>;
}

/* ----------------------------------------------------------- pieces ---- */

type IconType = ComponentProps<typeof Icon>["icon"];

/* eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles images through static requires. */
const CHOOSE_PHOTO = require("@/assets/images/welcome-3.jpg"); // laughing on a bench

/** The welcome screen's photo, carried over so the first step feels continuous. */
function ChooseArt({ height }: { height: number }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(400)}
      exiting={reduced ? undefined : FadeOut.duration(200)}
      style={[styles.art, { height }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={CHOOSE_PHOTO} alt="" contentFit="cover" contentPosition="center" style={StyleSheet.absoluteFill} />
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="artFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity="0.55" />
            <Stop offset="0.3" stopColor="#000000" stopOpacity="0.1" />
            <Stop offset="0.6" stopColor="#000000" stopOpacity="0.35" />
            <Stop offset="1" stopColor="#000000" stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#artFade)" />
      </Svg>
    </Animated.View>
  );
}

/** A way in: a dark pill with the icon on the left. */
function Option({ icon, label, onPress, busy }: { icon: IconType; label: string; onPress?: () => void; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.optionIcon}>
        <Icon icon={icon} size={22} color={pin.text} />
      </View>
      <Text maxFontSizeMultiplier={1.3} style={styles.optionLabel}>{busy ? "signing in…" : label.toLowerCase()}</Text>
    </Pressable>
  );
}

/**
 * Off until account deletion also revokes the Apple sign-in (an App Store
 * rule). Flip to true once that's built; everything else is in place.
 */
const APPLE_SIGN_IN = false;

/**
 * Apple and Google, shown only where they work: Apple on iPhones that support
 * it, Google once its client ids are configured. Nothing half-ready is shown.
 */
function Providers({ onDone, onError }: { onDone: () => void; onError: (m: string) => void }) {
  const { signInWithProvider } = useAuth();
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<"google" | "apple" | null>(null);
  const google = isGoogleConfigured();
  useEffect(() => {
    if (!APPLE_SIGN_IN) return;
    isAppleAvailable().then(setApple).catch(() => setApple(false));
  }, []);
  async function run(provider: "google" | "apple") {
    if (busy) return;
    setBusy(provider);
    try {
      const result = provider === "google" ? await googleSignIn() : await appleSignIn();
      if (!result) return;
      await signInWithProvider(provider, result.idToken, result.displayName);
      onDone();
    } catch (e) {
      onError(errorText(e));
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      {apple ? (
        // Apple's own button: the real logo and wording, drawn natively, as
        // Apple's guidelines ask for. White stands out on the dark screen.
        <View
          pointerEvents={busy ? "none" : "auto"}
          style={{ opacity: busy === "apple" ? 0.6 : 1 }}
        >
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={25}
            style={styles.appleButton}
            onPress={() => run("apple")}
          />
        </View>
      ) : null}
      {google ? (
        <Option icon={GoogleIcon} label="Continue with Google" busy={busy === "google"} onPress={() => run("google")} />
      ) : null}
    </>
  );
}

/**
 * Phone | Email or username, with a highlight that slides between them. The
 * two halves are the same width, so only the highlight's position animates
 * (a transform: no layout work per frame).
 */
// Kept for when phone log-in comes back (the log-in form shows it above the fields).
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function Tabs({ value, onChange, reduced }: { value: "phone" | "email"; onChange: (v: "phone" | "email") => void; reduced: boolean }) {
  const [half, setHalf] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    const to = value === "phone" ? 0 : half;
    x.set(reduced ? to : withTiming(to, { duration: 240, easing: EASE_OUT }));
  }, [value, half, reduced, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View style={styles.tabs} onLayout={(e: LayoutChangeEvent) => setHalf((e.nativeEvent.layout.width - 8) / 2)}>
      {half ? <Animated.View style={[styles.tabPill, { width: half }, pill]} /> : null}
      {(["phone", "email"] as const).map((t) => (
        <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: value === t }} onPress={() => onChange(t)} style={styles.tab}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.tabText, value === t && { color: "#000000" }]}>{t === "phone" ? "phone" : "email or username"}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Field(props: ComponentProps<typeof AppTextInput>) {
  return (
    <View style={styles.field}>
      <AppTextInput placeholderTextColor="#8B8B8B" keyboardAppearance="dark" selectionColor={ORANGE} style={styles.input} {...props} />
    </View>
  );
}

function PhoneField({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit: () => void }) {
  return (
    <View style={[styles.field, { flexDirection: "row", alignItems: "center", paddingHorizontal: 0 }]}>
      {/* Ghana only for now; more countries can join later. */}
      <View style={styles.country}>
        <Text style={{ color: pin.text, fontSize: 17 }}>GH +233</Text>
      </View>
      <AppTextInput
        value={value}
        onChangeText={onChange}
        placeholder="Phone number"
        placeholderTextColor="#8B8B8B"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        keyboardAppearance="dark"
        selectionColor={ORANGE}
        returnKeyType="next"
        onSubmitEditing={onSubmit}
        style={[styles.input, { paddingHorizontal: 14 }]}
      />
    </View>
  );
}

function PasswordField({ value, onChange, onSubmit, newPassword }: { value: string; onChange: (v: string) => void; onSubmit: () => void; newPassword?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={[styles.field, { flexDirection: "row", alignItems: "center", paddingRight: 4 }]}>
      <AppTextInput
        value={value}
        onChangeText={onChange}
        placeholder="Password"
        placeholderTextColor="#8B8B8B"
        secureTextEntry={!shown}
        autoCapitalize="none"
        autoCorrect={false}
        textContentType={newPassword ? "newPassword" : "password"}
        autoComplete={newPassword ? "new-password" : "current-password"}
        keyboardAppearance="dark"
        selectionColor={ORANGE}
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        style={styles.input}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={shown ? "Hide password" : "Show password"} onPress={() => setShown((s) => !s)} hitSlop={8} style={{ padding: 10 }}>
        <Icon icon={shown ? ViewIcon : EyeClosedIcon} size={20} color="#A8A8A8" />
      </Pressable>
    </View>
  );
}

/** Month / Day / Year, each opening a list in the app's sheet. */
function Birthday({ value, onChange }: { value: { m: string; d: string; y: string }; onChange: (v: { m: string; d: string; y: string }) => void }) {
  const [open, setOpen] = useState<"m" | "d" | "y" | null>(null);
  const label = (k: "m" | "d" | "y") => (k === "m" ? (value.m ? MONTHS[Number(value.m) - 1] : "Month") : k === "d" ? value.d || "Day" : value.y || "Year");
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {(["m", "d", "y"] as const).map((k) => (
        <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === "m" ? "Month" : k === "d" ? "Day" : "Year"} onPress={() => setOpen(k)} style={[styles.field, styles.select]}>
          <Text numberOfLines={1} style={{ flex: 1, color: value[k] ? pin.text : "#8B8B8B", fontSize: 17 }}>
            {label(k)}
          </Text>
          <Icon icon={ArrowDown01Icon} size={18} color={pin.text} />
        </Pressable>
      ))}
      <ListSheet
        visible={open !== null}
        onClose={() => setOpen(null)}
        title={open === "m" ? "Month" : open === "d" ? "Day" : "Year"}
        options={open === "m" ? MONTH_OPTIONS : open === "d" ? DAY_OPTIONS : YEAR_OPTIONS}
        selected={open ? value[open] || undefined : undefined}
        onSelect={(key) => open && onChange({ ...value, [open]: key })}
      />
    </View>
  );
}

/**
 * Six boxes over one real input, so the phone's code autofill (from the SMS)
 * and pasting just work.
 */
function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const input = useRef<TextInput>(null);
  return (
    <Pressable onPress={() => input.current?.focus()} style={{ marginVertical: 8 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={[styles.codeBox, i === value.length && styles.codeBoxActive]}>
            <Text style={{ color: pin.text, fontSize: 24, fontWeight: "700" }}>{value[i] ?? ""}</Text>
          </View>
        ))}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        autoFocus
        caretHidden
        accessibilityLabel="6-digit code"
        style={styles.codeInput}
      />
    </Pressable>
  );
}

function Resend({ at, busy, onResend }: { at: number; busy: boolean; onResend: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  return left > 0 ? (
    <Text style={[styles.hint, { textAlign: "center", marginLeft: 0 }]}>Resend code in {left}s</Text>
  ) : (
    <LinkText center onPress={() => !busy && onResend()}>
      Resend code
    </LinkText>
  );
}

function LinkText({ children, onPress, center }: { children: string; onPress: () => void; center?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={{ alignSelf: center ? "center" : "flex-start", marginLeft: center ? 0 : 10, paddingVertical: 4 }}>
      <Text maxFontSizeMultiplier={1.3} style={styles.linkText}>{children}</Text>
    </Pressable>
  );
}

/** The one button that moves things on: grey until it can. */
function Submit({ label, enabled, busy, onPress }: { label: string; enabled: boolean; busy: boolean; onPress: () => void }) {
  const on = enabled && !busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !on, busy }}
      disabled={!on}
      onPress={onPress}
      style={({ pressed }) => [styles.submit, on ? styles.submitOn : styles.submitOff, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
    >
      {busy ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text maxFontSizeMultiplier={1.3} style={[styles.submitLabel, { color: on ? "#000000" : "#6F6F6F" }]}>
          {label.toLowerCase()}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topbar: { height: 48, justifyContent: "center", paddingHorizontal: 12 },
  back: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  // Titan One, like the welcome screen. Room above the caps: a tight line box clips it on iOS.
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 34, lineHeight: 42, paddingTop: 2, textAlign: "center", marginTop: 8, marginBottom: 14 },
  art: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  brand: { fontFamily: "TitanOne", fontWeight: "400", letterSpacing: 0 },
  option: { height: 56, borderRadius: 999, backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626", alignItems: "center", justifyContent: "center", paddingHorizontal: 52 },
  optionIcon: { position: "absolute", left: 20 },
  optionLabel: { color: pin.text, fontFamily: "TitanOne", fontSize: 17, lineHeight: 22 },
  appleButton: { height: 50, width: "100%" },
  label: { color: pin.text, fontFamily: "TitanOne", fontSize: 17, lineHeight: 22, marginTop: 6 },
  hint: { color: "#A8A8A8", fontSize: 14, lineHeight: 19, marginLeft: 10, marginTop: -4 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginLeft: 4 },
  suggestion: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  suggestionOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  suggestionLabel: { color: "#D8D8D8", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  error: { color: "#FF8A9A", fontSize: 14, backgroundColor: "rgba(255,64,96,0.12)", borderRadius: 8, overflow: "hidden", paddingHorizontal: 14, paddingVertical: 10 },
  field: { minHeight: 50, borderRadius: 6, backgroundColor: FIELD, paddingHorizontal: 16, justifyContent: "center" },
  input: { flex: 1, color: pin.text, fontSize: 17, paddingVertical: 13 },
  country: { alignSelf: "stretch", justifyContent: "center", paddingHorizontal: 16, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: "#4A4A4A" },
  select: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14 },
  tabs: { alignSelf: "stretch", flexDirection: "row", padding: 4, borderRadius: 999, backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626", marginBottom: 14 },
  tabPill: { position: "absolute", top: 4, bottom: 4, left: 4, borderRadius: 999, backgroundColor: "#FFFFFF" },
  tab: { flex: 1, height: 42, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  tabText: { color: "#A8A8A8", fontFamily: "TitanOne", fontSize: 15, lineHeight: 19 },
  codeBox: { flex: 1, height: 58, borderRadius: 8, backgroundColor: FIELD, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "transparent" },
  codeBoxActive: { borderColor: pin.text },
  codeInput: { position: "absolute", width: 1, height: 1, opacity: 0 },
  submit: { height: 56, borderRadius: 999, alignItems: "center", justifyContent: "center", marginTop: 16 },
  submitOn: { backgroundColor: "#FFFFFF" },
  submitOff: { backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  submitLabel: { fontFamily: "TitanOne", fontSize: 18, lineHeight: 23 },
  linkText: { color: "#E6E6E6", fontFamily: "TitanOne", fontSize: 15, lineHeight: 19 },
  footLink: { color: ORANGE, fontFamily: "TitanOne", fontSize: 16 },
  legal: { color: "#8B8B8B", fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 22 },
  legalLink: { color: "#E6E6E6" },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#262626", alignItems: "center", paddingTop: 18 },
});
