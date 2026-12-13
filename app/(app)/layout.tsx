import type { Metadata, Viewport } from "next";
import { Providers } from "./_ui/providers";
import { Sidebar } from "./_ui/sidebar";
import { TopBar } from "./_ui/topbar";
import "./app.css";

export const metadata: Metadata = {
  title: { default: "Forooms", template: "%s · Forooms" },
  description: "Notice what culture teaches. Talk about it honestly. Forooms, from SpeakUp.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="fx">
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
