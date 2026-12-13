"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, signIn } from "../lib/forooms-api";
import { AuthShell } from "../components/auth/auth-shell";
import { SocialButtons, destinationFor } from "../components/auth/social-buttons";
import { PasswordInput } from "../components/auth/fields";
import { Brand } from "../components/brand";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      router.push(destinationFor(await signIn(email, password)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't connect. Try again.");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back."
      subtitle="Pick up the conversation where you left it."
      footer={<>New to <Brand />? <Link href="/signup">Create an account</Link></>}
    >
      <SocialButtons mode="signin" />
      <form onSubmit={submit} className="acct__form">
        <label className="acct__field">
          <span>Email</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        <label className="acct__field">
          <span>Password</span>
          <PasswordInput autoComplete="current-password" value={password} onChange={setPassword} />
        </label>
        {error ? <p className="acct__error" role="alert">{error}</p> : null}
        <button className="acct__button" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </AuthShell>
  );
}
