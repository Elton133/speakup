import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "./brand";
import "../legal.css";

export function LegalPage({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="legal-page">
      <header>
        <Link href="/" aria-label="Forooms home" className="legal-wordmark">
          forooms
        </Link>
        <Link href="/">Open <Brand /> ↗</Link>
      </header>
      <article>
        <p className="legal-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="legal-intro">{intro}</p>
        <p className="legal-date">Last updated December 13, 2026</p>
        {children}
      </article>
      <footer>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/community-guidelines">Community guidelines</Link>
      </footer>
    </main>
  );
}
