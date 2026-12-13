import { getPublicPost, postCard } from "../../../../lib/og";

/**
 * GET /post/:id/story → a 1080×1920 JPEG of the post for Instagram, TikTok,
 * WhatsApp Status and Snapchat Stories. The share menu offers it.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = await postCard(await getPublicPost(id), "story");
  image.headers.set("Content-Disposition", `inline; filename="forooms-${id}.jpg"`);
  return image;
}
