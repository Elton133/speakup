import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { AboutStory } from "../components/about/about-story";
import "../home.css";
import "./about.css";

export const metadata: Metadata = {
  title: "About",
  description:
    "SpeakUp is a Christian counter-cultural movement that helps every generation see what the culture is teaching them and answer it with truth.",
};

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main className="about">
        <AboutStory />
      </main>
      <SiteFooter />
    </>
  );
}
