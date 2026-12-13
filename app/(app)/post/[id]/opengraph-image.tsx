import { OG_SIZE, getPublicPost, postCard } from "../../../lib/og";

/** The picture WhatsApp, X, iMessage and Slack show for a post's link. */
export const alt = "A post on forooms";
export const size = OG_SIZE;
export const contentType = "image/jpeg";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return postCard(await getPublicPost(id), "og");
}
