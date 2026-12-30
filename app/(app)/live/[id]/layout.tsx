import type { Metadata } from "next";

// Shared room links (forooms.co/live/<id>) preview as a live room.
export const metadata: Metadata = {
  title: "Live room",
  description: "Someone's live right now on Forooms. Pull up a seat and listen in.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
