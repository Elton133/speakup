"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Menu01Icon } from "@hugeicons/core-free-icons";
import { BrandLogo } from "./brand-logo";

const LINKS = [
  { href: "/about", label: "About" },
  { href: "/#how", label: "How it works" },
  { href: "/community-guidelines", label: "Safety" },
];

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [onDark, setOnDark] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      // Dark glass whenever the bar sits over a section marked dark.
      const y = 42;
      const dark = Array.from(document.querySelectorAll<HTMLElement>("[data-header-dark]")).some((el) => {
        if (el.dataset.headerDark !== "true") return false;
        const r = el.getBoundingClientRect();
        return r.top <= y && r.bottom >= y;
      });
      setOnDark(dark);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`site-header ${scrolled ? "is-scrolled" : ""} ${onDark ? "is-dark" : ""}`}>
      <div className="site-header__bar glass">
        <Link href="/welcome" aria-label="SpeakUp home" className="site-header__logo">
          <BrandLogo compact />
        </Link>

        <nav aria-label="Main" className="site-header__nav" onMouseLeave={() => setHovered(null)}>
          {LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                onMouseEnter={() => setHovered(link.href)}
                onFocus={() => setHovered(link.href)}
              >
                {(hovered ?? (active ? link.href : null)) === link.href && (
                  <motion.span
                    layoutId="nav-bubble"
                    className="site-header__bubble"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="site-header__actions">
          <Link className="pill pill--accent site-header__cta" href="/welcome#join">
            Get early access
          </Link>
          <button
            className="site-header__menu"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <HugeiconsIcon icon={open ? Cancel01Icon : Menu01Icon} size={22} strokeWidth={2} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            aria-label="Mobile"
            className="site-header__sheet glass"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>
                {link.label}
              </Link>
            ))}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
