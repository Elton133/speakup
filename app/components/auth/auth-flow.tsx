"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ApiError, completeSignup, sendCode, signIn, verifyCode, type CodeChannel, type Me } from "../../lib/forooms-api";
import { Brand } from "../brand";
import { AppleButton, FacebookLogo, GoogleButton, QrIcon, SoonOption } from "./social-buttons";
import "./auth.css";

/**
 * Logging in and signing up, the way TikTok does it: pick a way in, enter a
 * phone (Ghana) or email, confirm with a 6-digit code (or a password), and
 * new people finish with a name and @username. Lives in a modal.
 */

export type AuthMode = "login" | "signup";
type Step = "choose" | "form" | "code" | "profile";
const ORDER: Record<Step, number> = { choose: 0, form: 1, code: 2, profile: 3 };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 100 }, (_, i) => THIS_YEAR - 4 - i);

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
const message = (err: unknown) => (err instanceof ApiError ? err.message : "Couldn't connect. Try again.");

export function AuthFlow({ initialMode = "login", reason, onDone }: { initialMode?: AuthMode; reason?: string | null; onDone: (user: Me) => void }) {
  const still = Boolean(useReducedMotion());
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [step, setStep] = useState<Step>("choose");
  // Phone sign-up is closed for now (the server refuses it too): signing up
  // is email only. Logging in keeps the phone tab for existing phone accounts.
  const [tab, setTab] = useState<"phone" | "email">(initialMode === "signup" ? "email" : "phone");
  const [usePassword, setUsePassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // What people type.
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [birth, setBirth] = useState({ m: "", d: "", y: "" });
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [parentEmail, setParentEmail] = useState("");

  // Where the code went.
  const [sentTo, setSentTo] = useState<{ channel: CodeChannel; to: string } | null>(null);
  const [resendAt, setResendAt] = useState(0);

  const birthDate = birth.y && birth.m && birth.d ? `${birth.y}-${birth.m.padStart(2, "0")}-${birth.d.padStart(2, "0")}` : "";
  const validBirth = birthDate !== "" && new Date(`${birthDate}T00:00:00Z`).toISOString().slice(0, 10) === birthDate;
  // Same conservative rule as the server: assume the younger age.
  const isKid = birth.y !== "" && THIS_YEAR - Number(birth.y) - 1 < 13;

  // Which way the steps slide: forward goes left, back goes right.
  const [dir, setDir] = useState(1);
  function go(next: Step) {
    setError(null);
    setDir(ORDER[next] >= ORDER[step] ? 1 : -1);
    setStep(next);
  }
  function switchMode(next: AuthMode) {
    setDir(1);
    setMode(next);
    setTab(next === "signup" ? "email" : "phone");
    setUsePassword(false);
    setPassword("");
    go("choose");
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function send(channel: CodeChannel, to: string) {
    const r = await sendCode(channel, to);
    setSentTo({ channel, to });
    setResendAt(Date.now() + r.resendIn * 1000);
    setCode("");
    go("code");
  }

  /* ---------------------------------------------------- the form step ---- */

  const phoneE164 = ghanaPhone(phone);
  const signupEmail = mode === "signup" && tab === "email";
  const formReady =
    mode === "login"
      ? tab === "phone"
        ? Boolean(phoneE164) && (!usePassword || password.length > 0)
        : identifier.trim().length > 0 && password.length > 0
      : validBirth && (signupEmail ? isEmail(email) && password.length >= 12 : Boolean(phoneE164));

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!formReady || busy) return;
    await run(async () => {
      if (mode === "login" && tab === "phone" && usePassword) return onDone(await signIn(phoneE164!, password));
      if (mode === "login" && tab === "email") return onDone(await signIn(identifier.trim(), password));
      if (signupEmail) return send("email", email.trim().toLowerCase());
      return send("sms", phoneE164!);
    });
  }

  /* ---------------------------------------------------- the code step ---- */

  async function submitCode(value = code) {
    if (value.length !== 6 || busy || !sentTo) return;
    await run(async () => {
      const r = await verifyCode(sentTo.channel, sentTo.to, value);
      if ("user" in r) return onDone(r.user);
      setTicket(r.ticket);
      go("profile");
    });
  }

  /* ------------------------------------------------- the profile step ---- */

  const profileReady =
    displayName.trim().length > 0 && /^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/.test(handle) && handle.length >= 3 && validBirth && (!isKid || isEmail(parentEmail));

  async function submitProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profileReady || busy) return;
    await run(async () => {
      onDone(
        await completeSignup({
          ticket,
          displayName: displayName.trim(),
          handle,
          birthDate,
          ...(isKid ? { parentEmail: parentEmail.trim() } : {}),
          ...(signupEmail && password ? { password } : {}),
        }),
      );
    });
  }

  /* ------------------------------------------------------------ views ---- */

  const back = step === "choose" ? null : () => go(step === "code" ? "form" : step === "profile" ? "code" : "choose");

  return (
    <div className="au">
      {back ? (
        <button type="button" className="au-back" onClick={back} aria-label="Back">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
        </button>
      ) : null}

      <div className="au-body">
        <AutoHeight still={still}>
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={`${mode}:${step}`}
              className="au-step"
              custom={dir}
              variants={{
                enter: (d: number) => (still ? { opacity: 1 } : { opacity: 0, x: 44 * d }),
                center: { opacity: 1, x: 0 },
                exit: (d: number) => (still ? { opacity: 1 } : { opacity: 0, x: -44 * d }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: still ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
            {step === "choose" ? (
              <>
                <h2 className="au-title">{mode === "login" ? <>Log in to <Brand /></> : <>Sign up for <Brand /></>}</h2>
                {reason ? <p className="au-reason">{reason}</p> : null}
                <div className="au-options">
                  {mode === "login" ? <SoonOption icon={<QrIcon />} label="Use QR code" /> : null}
                  <button type="button" className="au-option" onClick={() => go("form")}>
                    <PersonIcon />
                    <span>{mode === "signup" ? "Use email" : "Use phone or email"}</span>
                  </button>
                  <SoonOption icon={<FacebookLogo />} label="Continue with Facebook" />
                  <GoogleButton mode={mode} onSignedIn={onDone} onError={setError} />
                  <AppleButton onSignedIn={onDone} onError={setError} />
                </div>
                {error ? <p className="au-error" role="alert">{error}</p> : null}
                <p className="au-legal">
                  By continuing, you agree to our <Link href="/terms">Terms</Link> and acknowledge that you have read our <Link href="/privacy">Privacy Policy</Link>.
                </p>
              </>
            ) : null}

            {step === "form" ? (
              <form onSubmit={submitForm} className="au-form">
                <h2 className="au-title">{mode === "login" ? "Log in" : "Sign up"}</h2>

                {mode === "login" ? (
                  <div className="au-tabs" role="tablist">
                    {(["phone", "email"] as const).map((t) => (
                      <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "is-on" : ""} onClick={() => (setTab(t), setError(null))}>
                        {/* One highlight that slides between the two. */}
                        {tab === t ? <motion.span layoutId="au-tab-pill" className="au-tabs__pill" transition={{ type: "spring", stiffness: 520, damping: 40 }} /> : null}
                        <span className="au-tabs__label">{t === "phone" ? "Phone" : "Email or username"}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    <label className="au-label">
                      When&apos;s your birthday? <span className="au-req">*</span>
                    </label>
                    <div className="au-birthday">
                      <Select label="Month" value={birth.m} onChange={(m) => setBirth((b) => ({ ...b, m }))} options={MONTHS.map((name, i) => [String(i + 1), name])} />
                      <Select label="Day" value={birth.d} onChange={(d) => setBirth((b) => ({ ...b, d }))} options={Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)])} />
                      <Select label="Year" value={birth.y} onChange={(y) => setBirth((b) => ({ ...b, y }))} options={YEARS.map((y) => [String(y), String(y)])} />
                    </div>
                    <p className="au-hint">Your birthday won&apos;t be shown publicly.</p>
                    <label className="au-label">
                      {signupEmail ? "Enter your email" : "Enter your phone number"} <span className="au-req">*</span>
                    </label>
                  </>
                )}

                {/* The fields slide across in the direction of the switch, and the
                    card eases to the new height. */}
                <motion.div layout={!still} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }} className="au-panels">
                  <AnimatePresence mode="popLayout" initial={false} custom={tab === "email" ? 1 : -1}>
                    <motion.div
                      key={tab}
                      className="au-form"
                      custom={tab === "email" ? 1 : -1}
                      variants={{
                        enter: (dir: number) => (still ? { opacity: 1 } : { opacity: 0, x: 28 * dir }),
                        center: { opacity: 1, x: 0 },
                        exit: (dir: number) => (still ? { opacity: 1 } : { opacity: 0, x: -28 * dir }),
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: still ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                    >
                    {tab === "phone" ? (
                      <>
                        <PhoneField value={phone} onChange={setPhone} autoFocus={mode === "login"} />
                        {mode === "login" && usePassword ? <PasswordField value={password} onChange={setPassword} autoComplete="current-password" /> : null}
                        <button
                          type="button"
                          className="au-link"
                          onClick={() => {
                            setError(null);
                            if (mode === "login") setUsePassword((u) => !u);
                            else setTab("email");
                          }}
                        >
                          {mode === "login" ? (usePassword ? "Use a code instead" : "Use password") : "Use email"}
                        </button>
                      </>
                    ) : mode === "login" ? (
                      <>
                        <input className="au-field" type="text" autoComplete="username" placeholder="Email or username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoFocus />
                        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
                        <button
                          type="button"
                          className="au-link au-link--center"
                          onClick={() => {
                            // No reset link: a code to the email logs them straight in.
                            if (!isEmail(identifier)) return setError("Enter your email above, and we'll send you a code to log in.");
                            void run(() => send("email", identifier.trim().toLowerCase()));
                          }}
                        >
                          Forgot password? Log in with a code
                        </button>
                      </>
                    ) : (
                      <>
                        <input className="au-field" type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
                        <PasswordField value={password} onChange={setPassword} autoComplete="new-password" placeholder="Password" />
                        <p className="au-hint">At least 12 characters.</p>
                        <p className="au-hint">Signing up with a phone number isn&apos;t available yet.</p>
                      </>
                    )}
                    </motion.div>
                  </AnimatePresence>
                </motion.div>

                {error ? <p className="au-error" role="alert">{error}</p> : null}
                <button className="au-submit" disabled={!formReady || busy}>
                  {busy ? "…" : mode === "signup" || !usePassword && tab === "phone" ? "Send code" : "Log in"}
                </button>
              </form>
            ) : null}

            {step === "code" && sentTo ? (
              <div className="au-form">
                <h2 className="au-title">Enter 6-digit code</h2>
                <p className="au-hint au-hint--center">
                  Your code was sent to <strong>{sentTo.channel === "sms" ? showPhone(sentTo.to) : sentTo.to}</strong>
                </p>
                <CodeField
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    if (v.length === 6) void submitCode(v);
                  }}
                />
                {error ? <p className="au-error" role="alert">{error}</p> : null}
                <Resend at={resendAt} onResend={() => run(() => send(sentTo.channel, sentTo.to))} busy={busy} />
                <button type="button" className="au-submit" disabled={code.length !== 6 || busy} onClick={() => submitCode()}>
                  {busy ? "…" : "Next"}
                </button>
              </div>
            ) : null}

            {step === "profile" ? (
              <form onSubmit={submitProfile} className="au-form">
                <h2 className="au-title">Create your profile</h2>
                {!validBirth || mode === "login" ? (
                  <>
                    <label className="au-label">
                      When&apos;s your birthday? <span className="au-req">*</span>
                    </label>
                    <div className="au-birthday">
                      <Select label="Month" value={birth.m} onChange={(m) => setBirth((b) => ({ ...b, m }))} options={MONTHS.map((name, i) => [String(i + 1), name])} />
                      <Select label="Day" value={birth.d} onChange={(d) => setBirth((b) => ({ ...b, d }))} options={Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)])} />
                      <Select label="Year" value={birth.y} onChange={(y) => setBirth((b) => ({ ...b, y }))} options={YEARS.map((y) => [String(y), String(y)])} />
                    </div>
                    <p className="au-hint">Your birthday won&apos;t be shown publicly.</p>
                  </>
                ) : null}
                <label className="au-label">Name</label>
                <input className="au-field" autoComplete="name" maxLength={40} placeholder="Your name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoFocus />
                <label className="au-label">Username</label>
                <div className="au-field au-affix">
                  <span aria-hidden>@</span>
                  <input autoComplete="username" maxLength={24} placeholder="username" value={handle} onChange={(e) => setHandle(e.target.value.replace(/^@/, "").replace(/\s/g, ""))} />
                </div>
                <p className="au-hint">Letters, numbers and underscores. You can change it later.</p>
                {isKid ? (
                  <>
                    <label className="au-label">
                      A parent or guardian&apos;s email <span className="au-req">*</span>
                    </label>
                    <input className="au-field" type="email" placeholder="parent@example.com" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} />
                    <p className="au-hint">We&apos;ll ask them to say yes before anything opens.</p>
                  </>
                ) : null}
                {error ? <p className="au-error" role="alert">{error}</p> : null}
                <button className="au-submit" disabled={!profileReady || busy}>{busy ? "…" : "Sign up"}</button>
              </form>
            ) : null}
            </motion.div>
          </AnimatePresence>
        </AutoHeight>
      </div>

      <div className="au-foot">
        {mode === "login" ? (
          <>
            Don&apos;t have an account?{" "}
            <button type="button" onClick={() => switchMode("signup")}>Sign up</button>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <button type="button" onClick={() => switchMode("login")}>Log in</button>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Eases to the height of whatever is inside, measured rather than scaled, so
 * text never squashes while the card grows or shrinks between steps.
 */
function AutoHeight({ still, children }: { still: boolean; children: React.ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <motion.div className="au-autoheight" animate={{ height }} transition={{ duration: still ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}>
      <div ref={inner} className="au-autoheight__inner">
        {children}
      </div>
    </motion.div>
  );
}

/* ---------------------------------------------------------- fields ---- */

function PhoneField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="au-field au-phone">
      {/* Ghana only for now; more countries can join this list. */}
      <select aria-label="Country" defaultValue="GH">
        <option value="GH">GH +233</option>
      </select>
      <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="Phone number" value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} />
    </div>
  );
}

function PasswordField({ value, onChange, autoComplete, placeholder = "Password" }: { value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="au-field au-password">
      <input type={shown ? "text" : "password"} autoComplete={autoComplete} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"}>
        {shown ? <EyeIcon /> : <EyeOffIcon />}
      </button>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <select className={`au-field au-select ${value ? "" : "is-empty"}`} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>{label}</option>
      {options.map(([v, name]) => (
        <option key={v} value={v}>{name}</option>
      ))}
    </select>
  );
}

/**
 * Six boxes over one real input, so pasting, SMS autofill ("one-time-code")
 * and backspace all just work.
 */
function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="au-code" onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        className="au-code__input"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="6-digit code"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        autoFocus
      />
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className={`au-code__box ${i === value.length ? "is-active" : ""}`} aria-hidden>
          {value[i] ?? ""}
        </span>
      ))}
    </div>
  );
}

function Resend({ at, onResend, busy }: { at: number; onResend: () => void; busy: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  return left > 0 ? (
    <p className="au-hint au-hint--center">Resend code in {left}s</p>
  ) : (
    <button type="button" className="au-link au-link--center" onClick={onResend} disabled={busy}>
      Resend code
    </button>
  );
}

/* ----------------------------------------------------------- icons ---- */

function PersonIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="12" cy="7.5" r="4.5" />
      <path d="M3.5 21c.8-4.4 4.2-7 8.5-7s7.7 2.6 8.5 7z" />
    </svg>
  );
}
function EyeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EyeOffIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M3 3l18 18M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-3.2 4.1M6.6 6.6A17.6 17.6 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
    </svg>
  );
}
