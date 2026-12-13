import type { Metadata } from "next";
import { authorName, getPublicPost, snippet } from "../../../lib/og";

/** Title and description for a post's link preview (the picture is opengraph-image). */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const post = await getPublicPost(id);
  if (!post) return { title: "Post" };
  const who = authorName(post);
  const title = `${who} on Forooms`;
  const description = snippet(post.body || (post.topic ? `A post in ${post.topic}` : "A post on Forooms"), 180);
  return {
    title: { absolute: `${who}: "${snippet(post.body, 60)}" · Forooms` },
    description,
    openGraph: { type: "article", title, description, siteName: "Forooms", url: `/post/${id}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
