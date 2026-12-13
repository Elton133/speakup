import type { Metadata } from "next";
import { Brand } from "../components/brand";
import { LegalPage } from "../components/legal-page";

export const metadata: Metadata = { title: "Community guidelines" };

export default function GuidelinesPage() {
  return (
    <LegalPage
      eyebrow="Community guidelines"
      title="Disagree well."
      intro={
        <>
          <Brand /> works when people can say what they really think and still be treated like people. These are the
          few rules that make that possible. They apply everywhere: the feed, forums, Circles and Rooms.
        </>
      }
    >
      <section>
        <h2>Always welcome</h2>
        <p>
          Hard questions, doubt, strong opinions, disagreement, criticism of ideas, beliefs, institutions and leaders, and
          talking honestly about struggles like grief, mental health or addiction. Honest is the point.
        </p>
      </section>
      <section>
        <h2>Go after ideas, not people</h2>
        <p>No harassment, bullying, threats or insults aimed at a person. No hate against people for who they are.</p>
      </section>
      <section>
        <h2>Protect people</h2>
        <p>
          No sexual content. Nothing that sexualises anyone under 18, ever. Don&apos;t share anyone&apos;s private
          details, ask younger members for their age, location or photos, or try to move them to other apps. Don&apos;t
          encourage self-harm or violence.
        </p>
      </section>
      <section>
        <h2>Keep it real</h2>
        <p>
          Don&apos;t pretend to be someone else, spread things you know are false, post spam or scams, or sell things. Only
          share what you have the right to share.
        </p>
      </section>
      <section>
        <h2>What happens if something breaks them</h2>
        <p>
          Posts and messages are checked automatically right after they go live. If something breaks these guidelines,
          it&apos;s taken down and you&apos;re told why. Repeated or serious problems can limit your account or close it.
          If you think we got it wrong, write to support@speakup.forum.
        </p>
      </section>
      <section>
        <h2>If you need help</h2>
        <p>
          Report anything that worries you, and block anyone you don&apos;t want to hear from. If someone is in danger
          right now, contact your local emergency services. If you&apos;re struggling, free and confidential support lines
          are listed at findahelpline.com.
        </p>
      </section>
    </LegalPage>
  );
}
