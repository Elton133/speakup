import type { Metadata, Viewport } from "next";
import { DM_Sans, Titan_One } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
  axes: ["opsz"],
});

/** The forooms wordmark: Titan One (Google Fonts, Open Font License). */
const wordmark = Titan_One({ weight: "400", subsets: ["latin"], variable: "--font-wordmark", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "SpeakUp — Truth, unscripted",
    template: "%s · SpeakUp",
  },
  description:
    "SpeakUp is a Christian community that helps every generation see what the culture is teaching and answer it with truth.",
  applicationName: "SpeakUp",
  appleWebApp: {
    capable: true,
    title: "SpeakUp",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
  icons: {
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${dmSans.variable} ${wordmark.variable}`}>
      <body>{children}</body>
    </html>
  );
}
