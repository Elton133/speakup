"use client";

import { useState } from "react";

export const THIS_YEAR = new Date().getFullYear();
export const BIRTH_YEARS = Array.from({ length: 97 }, (_, i) => THIS_YEAR - 4 - i);
/** Same conservative rule as the server: assume the younger age. */
export const isKidYear = (year: string) => year !== "" && THIS_YEAR - Number(year) - 1 < 13;

/** A password box with a Show/Hide toggle. */
export function PasswordInput({ value, onChange, autoComplete, minLength }: { value: string; onChange: (v: string) => void; autoComplete: string; minLength?: number }) {
  const [shown, setShown] = useState(false);
  return (
    <span className="acct__affix">
      <input type={shown ? "text" : "password"} autoComplete={autoComplete} required minLength={minLength} value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="acct__peek" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"}>
        {shown ? "Hide" : "Show"}
      </button>
    </span>
  );
}

/** Birth year, and a parent's email when the year says under 13. */
export function AgeFields({ year, setYear, parentEmail, setParentEmail }: { year: string; setYear: (y: string) => void; parentEmail: string; setParentEmail: (e: string) => void }) {
  return (
    <>
      <label className="acct__field">
        <span>Year you were born</span>
        <select required value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="" disabled>Choose a year</option>
          {BIRTH_YEARS.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <small>It shapes what you see, and can only be set once.</small>
      </label>
      {isKidYear(year) ? (
        <label className="acct__field">
          <span>A parent or guardian&apos;s email</span>
          <input type="email" required value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} />
          <small>We&apos;ll ask them to say yes before anything opens.</small>
        </label>
      ) : null}
    </>
  );
}
