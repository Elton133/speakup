import type { Metadata, Viewport } from "next";
import { Titan_One } from "next/font/google";
import { Book } from "./book";
import "./welcome.css";

/** The forooms wordmark: Titan One (Google Fonts, Open Font License). */
const wordmark = Titan_One({ weight: "400", subsets: ["latin"], variable: "--font-wordmark", display: "swap" });

export const metadata: Metadata = {
  title: "Welcome to Forooms",
  description: "Rooms for real conversation: topics to explore, forums around voices you trust, small private circles, and one-on-one rooms. Forooms, from SpeakUp.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function WelcomePage() {
  return (
    <div className={wordmark.variable}>
      <Book />
    </div>
  );
}
