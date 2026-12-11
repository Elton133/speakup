"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, signIn } from "../lib/forooms-api";
import "../account.css";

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
      const user = await signIn(email, password);
      router.push(user.role === "moderator" || user.role === "admin" ? "/admin" : "/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't reach Forooms. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="acct">
      <div className="acct__card">
        <Link href="/" className="acct__brand">← Forooms</Link>
        <h1>Welcome back.</h1>
        <form onSubmit={submit}>
          <label>
            Email
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error ? <p className="acct__error" role="alert">{error}</p> : null}
          <button className="acct__button" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="acct__switch">
          New here? <Link href="/signup">Create an account</Link>
        </p>
      </div>
    </main>
  );
}
