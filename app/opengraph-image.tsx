import { OG_SIZE, siteCard } from "./lib/og";

/** The preview for any Forooms link without its own (home, welcome, topics…). */
export const alt = "forooms: rooms for real conversation";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return siteCard("og");
}
