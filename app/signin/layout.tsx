import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: { absolute: "Sign in · Forooms" } };
export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
