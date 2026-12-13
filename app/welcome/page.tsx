import type { Metadata, Viewport } from "next";
import { Book } from "./book";
import "./welcome.css";

export const metadata: Metadata = {
  title: "Welcome to Forooms",
  description: "Rooms for real conversation: topics to explore, forums around voices you trust, small private circles, and one-on-one rooms. Forooms, from SpeakUp.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function WelcomePage() {
  return (
    <Book />
  );
}
