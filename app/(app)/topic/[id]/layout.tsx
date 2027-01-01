import type { Metadata } from "next";
import { TOPIC_BLURBS, topicFromSlug } from "../../../lib/explore";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const topic = topicFromSlug(id);
  if (!topic) return { title: "Topic" };
  return { title: topic, description: TOPIC_BLURBS[topic] };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
