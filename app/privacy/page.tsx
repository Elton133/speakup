import type { Metadata } from "next";
import { Brand } from "../components/brand";
import { LegalPage } from "../components/legal-page";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Privacy"
      title="What we keep, and why."
      intro={
        <>
          This explains what <Brand /> (made by SpeakUp) collects, what it&apos;s used for, who helps us run it, and the
          choices you have.
        </>
      }
    >
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>Your account: email, name, handle, birth year, profile picture and bio. A parent&apos;s email for under-13s.</li>
          <li>What you share: posts, replies, messages in Rooms, Circles and forums, reactions, saves and uploads.</li>
          <li>How you use it: what you watch, like, skip or reply to, who you follow, and your device, so the feed fits you.</li>
          <li>If you sign in with Google or Apple: the basic profile they share with your permission.</li>
        </ul>
      </section>
      <section>
        <h2>How we use it</h2>
        <ul>
          <li>To run <Brand />: sign-in, your feed, conversations, notifications and media.</li>
          <li>
            To rank your feed. For under-18s we don&apos;t build a personal taste profile; they see popular and
            age-appropriate posts instead.
          </li>
          <li>To keep people safe: checking content against the guidelines, handling reports and stopping abuse.</li>
          <li>To fix problems and make the service better. We don&apos;t sell your personal information.</li>
        </ul>
      </section>
      <section>
        <h2>Anonymous posts and private messages</h2>
        <p>
          An anonymous post hides who you are from other people, but it&apos;s still linked to your account so safety
          tools work. Messages in Rooms and Circles are private to the people in them. Like everything else, they&apos;re
          checked automatically for safety, and they can be reviewed if someone reports them.
        </p>
      </section>
      <section>
        <h2>Who helps us run it</h2>
        <p>
          These companies process information for us, only to provide their service: MongoDB (database), Render
          (servers), Cloudflare (photos and videos), Anthropic (the automatic guidelines check, which reads the text and
          images being checked), Expo (phone notifications), Resend (email), Google and Apple (if you sign in with them),
          and the host that serves our website.
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <p>
          Your content stays until you delete it, it&apos;s taken down, or you delete your account. We keep some safety
          records for longer where we need them to prevent abuse or meet the law.
        </p>
      </section>
      <section>
        <h2>Your choices</h2>
        <p>
          You can edit your profile, post anonymously, turn notifications off, mute topics, block people, report content
          and delete your account from Settings in the <Brand /> app. For anything else, including a copy of your data,
          write to support@speakup.forum.
        </p>
      </section>
    </LegalPage>
  );
}
