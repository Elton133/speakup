import { OG_SIZE, getPublicProfile, profileCard } from "../../lib/og";

export const alt = "A profile on forooms";
export const size = OG_SIZE;
export const contentType = "image/jpeg";

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const raw = decodeURIComponent((await params).handle);
  return profileCard(raw.startsWith("@") ? await getPublicProfile(raw.slice(1)) : null);
}
