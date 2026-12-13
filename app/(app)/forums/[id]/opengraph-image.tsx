import { OG_SIZE, forumCard, getPublicForum } from "../../../lib/og";

export const alt = "A forum on forooms";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  return forumCard(await getPublicForum((await params).id));
}
