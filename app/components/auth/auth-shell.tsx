import Link from "next/link";
import "../../account.css";
import { Brand } from "../brand";

/**
 * Sign in, sign up and the finish step share one dark screen: the brand on
 * the left on wide screens, the form on the right. Phones get the form alone
 * with the wordmark on top.
 */
export function AuthShell({ title, subtitle, children, footer }: { title: React.ReactNode; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="acct">
      <aside className="acct__brandside" aria-hidden>
        <Link href="/welcome" className="acct__wordmark" tabIndex={-1}>forooms</Link>
        <div className="acct__pitch">
          <p className="acct__struck">Most apps keep you <s>scrolling.</s></p>
          <p className="acct__promise"><Brand /> keeps you <em>talking.</em></p>
        </div>
        <p className="acct__maker">A product of SpeakUp</p>
      </aside>

      <section className="acct__formside">
        <div className="acct__card">
          <Link href="/welcome" className="acct__wordmark acct__wordmark--top">forooms</Link>
          <header className="acct__head">
            <h1>{title}</h1>
            {subtitle ? <p>{subtitle}</p> : null}
          </header>
          {children}
          {footer ? <div className="acct__switch">{footer}</div> : null}
        </div>
      </section>
    </main>
  );
}
