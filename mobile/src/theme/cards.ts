import type { ImageSourcePropType } from "react-native";

/**
 * The cards text posts wear: grainy liquid gradients (the RED CARD set, the
 * first artboard, and two more made to match: lagoon and kente). The person picks one when
 * posting; the post keeps it. Older posts get one from their id.
 *
 * Shaped like the old tile colours ({ bg, fg }) so everything that drew a
 * coloured tile keeps working: `bg` is the card's average colour (shown while
 * the image loads), `fg` is the text colour, `image` is the card itself.
 *
 * Keep the ids in step with POST_CARDS on the server (models/post.ts).
 */
export type PostCard = { id: string; name: string; image: ImageSourcePropType; bg: string; fg: string };

/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles images through static requires. */
export const POST_CARDS: PostCard[] = [
  { id: "aurora", name: "aurora", image: require("@/assets/images/cards/aurora.jpg"), bg: "#622C69", fg: "#FFFFFF" },
  { id: "red-1", name: "red", image: require("@/assets/images/cards/red-1.jpg"), bg: "#3C1C1B", fg: "#FFFFFF" },
  { id: "red-2", name: "eye", image: require("@/assets/images/cards/red-2.jpg"), bg: "#47201C", fg: "#FFFFFF" },
  { id: "red-3", name: "glow", image: require("@/assets/images/cards/red-3.jpg"), bg: "#42211D", fg: "#FFFFFF" },
  { id: "red-4", name: "wave", image: require("@/assets/images/cards/red-4.jpg"), bg: "#3E1F1D", fg: "#FFFFFF" },
  { id: "lagoon", name: "lagoon", image: require("@/assets/images/cards/lagoon.jpg"), bg: "#226F5B", fg: "#FFFFFF" },
  { id: "kente", name: "kente", image: require("@/assets/images/cards/kente.jpg"), bg: "#7D661E", fg: "#FFFFFF" },
];
/* eslint-enable @typescript-eslint/no-require-imports */

const byId = new Map(POST_CARDS.map((c) => [c.id, c]));

/** A card by its id, if it still exists. */
export function cardById(id: string | null | undefined) {
  return id ? (byId.get(id) ?? null) : null;
}

/** A card picked at random: the default on the create screen. */
export function randomCard() {
  return POST_CARDS[Math.floor(Math.random() * POST_CARDS.length)]!;
}

/** The card a post wears: the one it was posted with, else one from its id. */
export function cardFor(post: { id: string; card?: string | null }): PostCard {
  if (post.card) {
    const chosen = byId.get(post.card);
    if (chosen) return chosen;
  }
  let hash = 0;
  for (let i = 0; i < post.id.length; i++) hash = (hash * 31 + post.id.charCodeAt(i)) | 0;
  return POST_CARDS[Math.abs(hash) % POST_CARDS.length]!;
}

/**
 * What sits behind someone's profile header: their own photo when they've
 * uploaded one, else their chosen card, else one picked from their id.
 */
export function coverOf(person: { id: string; profileCard?: string | null; coverUrl?: string | null }): ImageSourcePropType {
  if (person.coverUrl) return { uri: person.coverUrl };
  return (cardById(person.profileCard) ?? cardFor({ id: person.id })).image;
}

/** Laid over a card so white text reads on its brightest swirls. */
export const CARD_SCRIM = "rgba(0,0,0,0.22)";
