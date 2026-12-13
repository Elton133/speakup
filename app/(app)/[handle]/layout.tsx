import type { Metadata } from "next";
import { getPublicProfile, snippet } from "../../lib/og";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const raw = decodeURIComponent((await params).handle);
  const profile = raw.startsWith("@") ? await getPublicProfile(raw.slice(1)) : null;
  if (!profile) return {};
  const title = `${profile.displayName} (@${profile.handle})`;
  const description = profile.bio ? snippet(profile.bio, 160) : `${profile.displayName} is on Forooms.`;
  return {
    title,
    description,
    openGraph: { type: "profile", title: `${title} on Forooms`, description, siteName: "Forooms", url: `/@${profile.handle}` },
    twitter: { card: "summary_large_image", title: `${title} on Forooms`, description },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
