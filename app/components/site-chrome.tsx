export { SiteHeader } from "./site-header";
import Link from "next/link";
import { BrandLogo } from "./brand-logo";

export function SiteFooter() {
  return (
    <footer className="site-footer" data-header-dark="true">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <BrandLogo inverse />
          <p>Truth, unscripted. Light, unhindered.</p>
        </div>
        <nav aria-label="Footer" className="site-footer__cols">
          <div>
            <h3>SpeakUp</h3>
            <Link href="/about">About</Link>
            <Link href="/welcome#how">How it works</Link>
            <Link href="/welcome#generations">Who it&apos;s for</Link>
          </div>
          <div>
            <h3>Trust</h3>
            <Link href="/community-guidelines">Community guidelines</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </nav>
      </div>
      <div className="site-footer__base">
        <span>© {new Date().getFullYear()} SpeakUp</span>
        <span>Built to carry the light</span>
      </div>
    </footer>
  );
}

