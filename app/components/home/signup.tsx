"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { BrandLogo } from "../brand-logo";
import Image from "next/image";
import { PHOTOS } from "../photos";
import { EASE } from "../motion";

/**
 * Where sign-ups are sent. Not wired to a backend yet: until this is set the
 * form says sign-ups open soon instead of pretending to save anything.
 */
const WAITLIST_URL = process.env.NEXT_PUBLIC_WAITLIST_URL;

const ROLES = ["A parent", "A teen", "A young adult", "A church leader", "Someone who cares"];

export function SignupSection() {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!WAITLIST_URL) {
      setState("error");
      setMessage("Sign-ups open soon. Check back shortly.");
      return;
    }
    setState("sending");
    try {
      const res = await fetch(WAITLIST_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      if (!res.ok) throw new Error();
      setState("done");
    } catch {
      setState("error");
      setMessage("That didn't go through. Please try again.");
    }
  }

  return (
    <section id="join" className="signup" aria-labelledby="signup-title" data-header-dark="true">
      <div className="signup__bg" aria-hidden="true">
        <Image src={PHOTOS.door.src} alt="" fill sizes="100vw" />
      </div>
      <div className="signup__shade" aria-hidden="true" />

      <div className="signup__inner container">
        <motion.h2
          id="signup-title"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.8, ease: EASE }}
        >
          Sign up to speak up
        </motion.h2>

        <motion.div
          className="signup__card"
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
        >
          <BrandLogo />
          <h3>Welcome to SpeakUp</h3>
          <p className="signup__sub">Be the first to know when the app launches</p>

          {state === "done" ? (
            <p className="signup__done">You&apos;re on the list. We&apos;ll email you at launch.</p>
          ) : (
            <form onSubmit={submit} className="signup__form">
              <label>
                <span>Email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                <span>I&apos;m…</span>
                <select required value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="" disabled>
                    Choose one
                  </option>
                  {ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <button className="pill pill--accent pill--lg pill--block" disabled={state === "sending"}>
                {state === "sending" ? "Sending…" : "Continue"}
              </button>
              {state === "error" && (
                <p className="signup__error" role="alert">
                  {message}
                </p>
              )}
            </form>
          )}

          <p className="signup__legal">
            By continuing, you agree to SpeakUp&apos;s <Link href="/terms">Terms of Service</Link> and
            acknowledge you&apos;ve read our <Link href="/privacy">Privacy Policy</Link>.
          </p>
          <p className="signup__foot">
            Want to know more first? <Link href="/about">Read our story</Link>
          </p>
        </motion.div>
      </div>
    </section>
  );
}
