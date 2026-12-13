import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "../components/brand";
import { LegalPage } from "../components/legal-page";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Terms"
      title="The deal, in plain words."
      intro={
        <>
          <Brand /> is a place for honest questions and good conversation. It is made by SpeakUp. By using it, you agree to
          these terms.
        </>
      }
    >
      <section>
        <h2>Who can join</h2>
        <p>
          You need to be 13 or older. Children under 13 can join only through the kids sign-up, with a parent or guardian
          saying yes first. Use your real age: it decides what you see and who can reach you, and it can only be set once.
        </p>
      </section>
      <section>
        <h2>Your account</h2>
        <p>
          Keep your password to yourself and tell us if you think someone else is using your account. One person, one
          account. Don&apos;t pretend to be someone you&apos;re not.
        </p>
      </section>
      <section>
        <h2>What you post</h2>
        <p>
          What you post stays yours. You give SpeakUp permission to store it, show it and share it inside{" "}
          <Brand /> (and in links you choose to share), only so the service can work. Only post things you have the
          right to share. If you delete a post, it stops being shown.
        </p>
      </section>
      <section>
        <h2>How we keep it safe</h2>
        <p>
          Everything follows the <Link href="/community-guidelines">community guidelines</Link>. Posts and messages go
          live straight away and are then checked automatically against them. Anything that breaks them is taken down,
          and we tell you why. People can also report things to us. Depending on how serious it is, we may remove
          content, limit how far it reaches, restrict features or close an account. Disagreeing with someone is never a
          reason on its own.
        </p>
      </section>
      <section>
        <h2>What we can&apos;t promise</h2>
        <p>
          <Brand /> is offered as it is and will keep changing. Conversations here are not professional medical, legal,
          financial or other advice. As far as the law allows, SpeakUp isn&apos;t responsible for indirect losses from
          using the service.
        </p>
      </section>
      <section>
        <h2>Leaving</h2>
        <p>
          You can delete your account at any time from Settings in the <Brand /> app. We can close accounts that
          seriously or repeatedly break these terms.
        </p>
      </section>
      <section>
        <h2>Changes and contact</h2>
        <p>
          If these terms change in a way that matters, we&apos;ll tell you in the app first. Questions, or a decision
          you think we got wrong: support@speakup.forum.
        </p>
      </section>
    </LegalPage>
  );
}
