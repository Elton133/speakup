import { ArrowLeft01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Link, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { AuthField } from "@/components/auth-field";
import { Icon } from "@/components/icon";
import { PressableScale } from "@/components/pressable-scale";
import { ProviderButtons } from "@/components/provider-buttons";
import { PinHeader } from "@/components/pin-ui";
import { YearWheel } from "@/components/year-wheel";
import { ageGroupFromBirthYear } from "@/api/ages";
import { useAuth } from "@/auth/auth-context";
import { ApiError } from "@/lib/api-client";
import { useSocial } from "@/theme/social";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Field = "email" | "password" | "handle" | "displayName" | "birthYear" | "parentEmail";
type Errors = Partial<Record<Field | "form", string>>;
type Step = "born" | "grownup" | "details";

/** Lifts the server's per-field Zod errors onto the matching inputs. */
function fieldErrors(e: unknown): Errors {
  if (!(e instanceof ApiError)) return { form: "Could not create your account. Try again." };
  const props = (e.details as { properties?: Record<string, { errors?: string[] }> } | undefined)
    ?.properties;
  if (!props) return { form: e.message };
  const out: Errors = {};
  for (const key of ["email", "password", "handle", "displayName", "birthYear", "parentEmail"] as const) {
    const first = props[key]?.errors?.[0];
    if (first) out[key] = first;
  }
  return Object.keys(out).length ? out : { form: e.message };
}


/* ---------------------------------------------------------------- screen ---- */

function StepHeader({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 16 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={12} onPress={onBack} style={{ width: 56 }}>
        <Icon icon={ArrowLeft01Icon} size={28} color={pin.text} strokeWidth={1.5} />
      </Pressable>
    </View>
  );
}

function PrimaryButton({ label, onPress, busy, disabled }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 50,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 16,
        borderCurve: "continuous",
        backgroundColor: ORANGE,
        opacity: busy ? 0.7 : disabled ? 0.45 : 1,
      }}
    >
      {busy ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "600" }}>{label}</Text>
      )}
    </PressableScale>
  );
}

export default function SignUpScreen() {
  const s = useSocial();
  const { signUp } = useAuth();
  const [step, setStep] = useState<Step>("born");
  const [birthYear, setBirthYear] = useState<number | null>(null);
  const [parentEmail, setParentEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const isKid = birthYear !== null && ageGroupFromBirthYear(birthYear) === "kids";

  function back() {
    if (step === "details") setStep(isKid ? "grownup" : "born");
    else if (step === "grownup") setStep("born");
  }

  // Android's back button walks the steps too, instead of leaving sign-up.
  useEffect(() => {
    if (step === "born") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (step === "details") setStep(isKid ? "grownup" : "born");
      else setStep("born");
      return true;
    });
    return () => sub.remove();
  }, [step, isKid]);

  function continueFromBorn() {
    if (birthYear === null) {
      setErrors({ birthYear: "Scroll or tap to choose your year." });
      return;
    }
    setErrors({});
    setStep(isKid ? "grownup" : "details");
  }

  function continueFromGrownup() {
    const out: Errors = {};
    if (!EMAIL.test(parentEmail.trim())) out.parentEmail = "Type your grown-up's email address.";
    if (!consent) out.form = "Tick the box to let us email your grown-up.";
    setErrors(out);
    if (!Object.keys(out).length) setStep("details");
  }

  async function submit() {
    if (busy) return;
    setErrors({});
    setBusy(true);
    try {
      await signUp({
        email: email.trim(),
        password,
        handle: handle.trim(),
        displayName: displayName.trim(),
        birthYear: birthYear ?? undefined,
        parentEmail: isKid ? parentEmail.trim() : undefined,
      });
      router.replace("/");
    } catch (e) {
      const next = fieldErrors(e);
      setErrors(next);
      // Send the person to the step that holds the field the server rejected.
      if (next.birthYear) setStep("born");
      else if (next.parentEmail) setStep("grownup");
    } finally {
      setBusy(false);
    }
  }

  const clear = (key: keyof Errors) => () =>
    setErrors((cur) => (cur[key] || cur.form ? { ...cur, [key]: undefined, form: undefined } : cur));

  const formError = errors.form ? (
    <Text accessibilityLiveRegion="polite" style={{ color: s.like, fontSize: 13, fontWeight: "700" }}>
      {errors.form}
    </Text>
  ) : null;

  const signInLink = (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
      <Text style={{ color: s.muted, fontSize: 14 }}>Already have an account?</Text>
      <Link href="/sign-in" replace asChild>
        <Text accessibilityRole="link" style={{ color: pin.text, fontSize: 14, fontWeight: "600" }}>
          Sign in
        </Text>
      </Link>
    </View>
  );

  const scrollProps = {
    contentInsetAdjustmentBehavior: "never" as const,
    keyboardShouldPersistTaps: "handled" as const,
    automaticallyAdjustKeyboardInsets: true,
    contentContainerStyle: { padding: 24, paddingTop: 8, paddingBottom: 48, gap: 24 },
  };

  if (step === "born") {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader />
        <ScrollView {...scrollProps}>
          <View style={{ gap: 6 }}>
            <Text style={{ color: pin.text, fontSize: 28, lineHeight: 33, fontWeight: "600", letterSpacing: -0.6 }}>
              When were you born?
            </Text>
            <Text style={{ color: s.muted, fontSize: 15, lineHeight: 22 }}>
              Just the year. It helps us set SpeakUp up the right way for you. We never show it on your profile.
            </Text>
          </View>
          <YearWheel
            value={birthYear}
            onChange={(y) => {
              setBirthYear(y);
              clear("birthYear")();
            }}
          />
          {errors.birthYear ? (
            <Text accessibilityLiveRegion="polite" style={{ color: s.like, fontSize: 13, fontWeight: "700" }}>
              {errors.birthYear}
            </Text>
          ) : null}
          <PrimaryButton label={birthYear ? `Continue with ${birthYear}` : "Continue"} onPress={continueFromBorn} />
          {signInLink}
        </ScrollView>
      </View>
    );
  }

  if (step === "grownup") {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <StepHeader onBack={back} />
        <ScrollView {...scrollProps}>
          <View style={{ gap: 8 }}>
            <Text style={{ color: pin.text, fontSize: 28, lineHeight: 33, fontWeight: "600", letterSpacing: -0.6 }}>
              SpeakUp Kids needs a grown-up
            </Text>
            <Text style={{ color: s.muted, fontSize: 15, lineHeight: 22 }}>
              You get your own kids space with stories, quizzes and stars. First, a parent or carer has to say yes. We
              will send them an email.
            </Text>
          </View>
          <AuthField
            label="Your grown-up's email"
            value={parentEmail}
            onChangeText={(v) => {
              setParentEmail(v);
              clear("parentEmail")();
            }}
            placeholder="grown-up@example.com"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
            error={errors.parentEmail}
          />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            accessibilityLabel="It's OK to email my grown-up to ask if I can use SpeakUp Kids"
            onPress={() => {
              setConsent((c) => !c);
              clear("form")();
            }}
            style={{ flexDirection: "row", gap: 14, alignItems: "center", minHeight: 56 }}
          >
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 9,
                borderWidth: 2,
                borderColor: consent ? ORANGE : pin.hairline,
                backgroundColor: consent ? ORANGE : "transparent",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {consent ? <Icon icon={Tick02Icon} size={20} color="#FFFFFF" strokeWidth={3} /> : null}
            </View>
            <Text style={{ flex: 1, color: pin.text, fontSize: 15, lineHeight: 21 }}>
              It&apos;s OK to email my grown-up to ask if I can use SpeakUp Kids.
            </Text>
          </Pressable>
          {formError}
          <PrimaryButton label="Continue" onPress={continueFromGrownup} />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <StepHeader onBack={back} />
      <ScrollView {...scrollProps}>
        <View style={{ gap: 6 }}>
          <Text style={{ color: pin.text, fontSize: 28, lineHeight: 33, fontWeight: "600", letterSpacing: -0.6 }}>
            {isKid ? "Make your Kids account." : "Create your account."}
          </Text>
          <Text style={{ color: s.muted, fontSize: 15, lineHeight: 22 }}>
            {isKid
              ? "Nobody else can see or message you in SpeakUp Kids."
              : "You can always post anonymously once you are in."}
          </Text>
        </View>

        <View style={{ gap: 16 }}>
          <AuthField
            label="Name"
            value={displayName}
            onChangeText={(v) => {
              setDisplayName(v);
              clear("displayName")();
            }}
            placeholder={isKid ? "Your first name" : "Your name"}
            textContentType="name"
            autoComplete="name"
            autoCapitalize="words"
            returnKeyType="next"
            error={errors.displayName}
            hint={isKid ? "Just your first name is perfect." : undefined}
          />
          <AuthField
            label="Username"
            value={handle}
            onChangeText={(v) => {
              // Mirror the server's rule as you type so the field cannot hold
              // something that will certainly be rejected.
              setHandle(v.replace(/[^A-Za-z0-9_]/g, "").toLowerCase());
              clear("handle")();
            }}
            placeholder={isKid ? "starfinder" : "eltonspeaks"}
            textContentType="username"
            autoComplete="username-new"
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            returnKeyType="next"
            error={errors.handle}
            hint={isKid ? "Pick a fun one. Don't use your real name." : "Letters, numbers and underscores."}
          />
          <AuthField
            label={isKid ? "Email (yours or your grown-up's)" : "Email"}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              clear("email")();
            }}
            placeholder="you@example.com"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            error={errors.email}
          />
          <AuthField
            label="Password"
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              clear("password")();
            }}
            placeholder="At least 12 characters"
            secureTextEntry
            textContentType="newPassword"
            autoComplete="new-password"
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={submit}
            error={errors.password}
            hint="Length matters more than symbols. A short phrase works well."
          />
        </View>

        {formError}

        <PrimaryButton label={isKid ? "Ask my grown-up" : "Create account"} onPress={submit} busy={busy} />

        {/* Provider sign-up skips the birth-year answer on the server today,
            so it is not offered to children at all. */}
        {isKid ? null : <ProviderButtons />}

        {signInLink}
      </ScrollView>
    </View>
  );
}
