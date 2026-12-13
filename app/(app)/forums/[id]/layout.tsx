import type { Metadata } from "next";
import { getPublicForum, snippet } from "../../../lib/og";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const forum = await getPublicForum(id);
  if (!forum) return { title: "Forum" };
  const description = snippet(forum.description || `A forum on Forooms with ${forum.memberCount} members.`, 160);
  return {
    title: forum.name,
    description,
    openGraph: { type: "website", title: `${forum.name} · Forooms`, description, siteName: "Forooms", url: `/forums/${id}` },
    twitter: { card: "summary_large_image", title: `${forum.name} · Forooms`, description },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
