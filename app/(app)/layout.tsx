import type { Metadata, Viewport } from "next";
import { Titan_One } from "next/font/google";
import { Providers } from "./_ui/providers";
import { Sidebar } from "./_ui/sidebar";
import { TopBar } from "./_ui/topbar";
import "./app.css";

/** The forooms wordmark: Titan One (Google Fonts, Open Font License). */
const wordmark = Titan_One({ weight: "400", subsets: ["latin"], variable: "--font-wordmark", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Forooms", template: "%s · Forooms" },
  description: "Notice what culture teaches. Talk about it honestly. Forooms, from SpeakUp.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`fx ${wordmark.variable}`}>
      <Providers>
        <Sidebar />
        <main className="fx-main">
          <TopBar />
          {children}
        </main>
      </Providers>
    </div>
  );
}
