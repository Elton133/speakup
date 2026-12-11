import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { Hero } from "../components/home/hero";
import { Story } from "../components/home/story";
import { Darkness } from "../components/home/darkness";
import { Generations } from "../components/home/generations";
import { SignupSection } from "../components/home/signup";
import { ScrollWords } from "../components/motion";
import "../home.css";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <section className="section statement">
          <div className="container">
            <p className="label">Why SpeakUp</p>
            <ScrollWords
              className="statement__text"
              text="The culture is teaching children every day, and most of us have stopped noticing. SpeakUp is a place to notice again, to ask honest questions, and to answer them with truth."
            />
          </div>
        </section>
        <Story />
        <Darkness />
        <Generations />
        <SignupSection />
      </main>
      <SiteFooter />
    </>
  );
}
