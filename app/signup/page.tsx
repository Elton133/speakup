"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, signUp } from "../lib/forooms-api";
import { AuthShell } from "../components/auth/auth-shell";
import { SocialButtons } from "../components/auth/social-buttons";
import { AgeFields, PasswordInput, isKidYear } from "../components/auth/fields";
import { Brand } from "../components/brand";

export default function SignUpPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", handle: "", displayName: "" });
  const [password, setPassword] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: key === "handle" ? e.target.value.replace(/^@/, "") : e.target.value })),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signUp({ ...form, password, birthYear: Number(birthYear), ...(isKidYear(birthYear) ? { parentEmail } : {}) });
      router.push("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't connect. Try again.");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title={<>Join <Brand />.</>}
      subtitle="Rooms for real conversation. Free, and it takes a minute."
      footer={<>Already on <Brand />? <Link href="/signin">Sign in</Link></>}
    >
      <SocialButtons mode="signup" />
      <form onSubmit={submit} className="acct__form">
        <div className="acct__pair">
          <label className="acct__field">
            <span>Name</span>
            <input autoComplete="name" required maxLength={40} placeholder="Ama Owusu" {...field("displayName")} />
          </label>
          <label className="acct__field">
            <span>Handle</span>
            <span className="acct__affix acct__affix--at">
              <i aria-hidden>@</i>
              <input autoComplete="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores" placeholder="ama" {...field("handle")} />
            </span>
          </label>
        </div>
        <label className="acct__field">
          <span>Email</span>
          <input type="email" autoComplete="email" required placeholder="you@example.com" {...field("email")} />
        </label>
        <label className="acct__field">
          <span>Password</span>
          <PasswordInput autoComplete="new-password" minLength={12} value={password} onChange={setPassword} />
          <small>At least 12 characters.</small>
        </label>
        <AgeFields year={birthYear} setYear={setBirthYear} parentEmail={parentEmail} setParentEmail={setParentEmail} />
        {error ? <p className="acct__error" role="alert">{error}</p> : null}
        <button className="acct__button" disabled={busy}>{busy ? "Creating your account…" : "Create account"}</button>
        <p className="acct__legal">
          By joining you agree to the <Link href="/terms">Terms</Link> and <Link href="/community-guidelines">Community guidelines</Link>, and our <Link href="/privacy">Privacy policy</Link>.
        </p>
      </form>
    </AuthShell>
  );
}
