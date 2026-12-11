"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, signUp } from "../lib/forooms-api";
import "../account.css";

const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 97 }, (_, i) => THIS_YEAR - 4 - i);

export default function SignUpPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "", handle: "", displayName: "", parentEmail: "" });
  const [birthYear, setBirthYear] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Same conservative rule as the server: assume the younger age.
  const isKid = birthYear !== "" && THIS_YEAR - Number(birthYear) - 1 < 13;
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signUp({
        email: form.email,
        password: form.password,
        handle: form.handle,
        displayName: form.displayName,
        birthYear: Number(birthYear),
        ...(isKid ? { parentEmail: form.parentEmail } : {}),
      });
      router.push("/");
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
        <h1>Join Forooms.</h1>
        <p>Notice what culture teaches. Talk about it honestly.</p>
        <form onSubmit={submit}>
          <label>
            Name
            <input autoComplete="name" required maxLength={40} {...field("displayName")} />
          </label>
          <label>
            Handle
            <input autoComplete="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" {...field("handle")} />
          </label>
          <label>
            Email
            <input type="email" autoComplete="email" required {...field("email")} />
          </label>
          <label>
            Password
            <input type="password" autoComplete="new-password" required minLength={12} {...field("password")} />
          </label>
          <label>
            Year you were born
            <select required value={birthYear} onChange={(e) => setBirthYear(e.target.value)}>
              <option value="" disabled>Choose a year</option>
              {YEARS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
          {isKid ? (
            <label>
              A parent or guardian&apos;s email
              <input type="email" required {...field("parentEmail")} />
              <span className="acct__note">We&apos;ll ask them to say yes before anything opens.</span>
            </label>
          ) : null}
          {error ? <p className="acct__error" role="alert">{error}</p> : null}
          <button className="acct__button" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
          <p className="acct__note">At least 12 characters for the password. Your birth year can only be set once.</p>
        </form>
        <p className="acct__switch">
          Already have an account? <Link href="/signin">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
