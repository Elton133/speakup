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
  // Link previews need absolute URLs for their images.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.forooms.co"),
  openGraph: { siteName: "Forooms", type: "website" },
  twitter: { card: "summary_large_image" },
  title: {
    default: "Forooms",
    template: "%s · Forooms",
  },
  description:
    "Rooms for real conversation: explore topics, join forums, keep small private circles and talk one-on-one. Forooms is a product of SpeakUp.",
  applicationName: "Forooms",
  appleWebApp: {
    capable: true,
    title: "Forooms",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
  icons: {
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${dmSans.variable} ${wordmark.variable}`}>
      <body>{children}</body>
    </html>
  );
}
