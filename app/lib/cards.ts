/**
 * The art cards text posts wear, the same set as the app (mobile/src/theme/
 * cards.ts) and in the same order, so a post looks the same everywhere. Keep
 * the ids in step with POST_CARDS on the server (models/post.ts).
 */
export type Card = { id: string; name: string; image: string; bg: string; fg: string };

export const POST_CARDS: Card[] = [
  { id: "aurora", name: "aurora", image: "/cards/aurora.jpg", bg: "#622C69", fg: "#FFFFFF" },
  { id: "red-1", name: "red", image: "/cards/red-1.jpg", bg: "#5C1113", fg: "#FFFFFF" },
  { id: "red-2", name: "eye", image: "/cards/red-2.jpg", bg: "#9B2E3C", fg: "#FFFFFF" },
  { id: "red-3", name: "glow", image: "/cards/red-3.jpg", bg: "#A4253B", fg: "#FFFFFF" },
  { id: "red-4", name: "wave", image: "/cards/red-4.jpg", bg: "#841C23", fg: "#FFFFFF" },
  { id: "lagoon", name: "lagoon", image: "/cards/lagoon.jpg", bg: "#226F5B", fg: "#FFFFFF" },
  { id: "kente", name: "kente", image: "/cards/kente.jpg", bg: "#7D661E", fg: "#FFFFFF" },
];

const byId = new Map(POST_CARDS.map((c) => [c.id, c]));

export function cardById(id: string | null | undefined) {
  return id ? (byId.get(id) ?? null) : null;
}

export function randomCard() {
  return POST_CARDS[Math.floor(Math.random() * POST_CARDS.length)]!;
}

/** The card a post wears: the one it was posted with, else one from its id (same hash as the app). */
export function cardFor(post: { id: string; card?: string | null }): Card {
  const chosen = cardById(post.card);
  if (chosen) return chosen;
  let hash = 0;
  for (let i = 0; i < post.id.length; i++) hash = (hash * 31 + post.id.charCodeAt(i)) | 0;
  return POST_CARDS[Math.abs(hash) % POST_CARDS.length]!;
}

/** Behind a profile header: their own photo, else their card, else one from their id. */
export function coverOf(person: { id: string; profileCard?: string | null; coverUrl?: string | null }) {
  return person.coverUrl || (cardById(person.profileCard) ?? cardFor({ id: person.id })).image;
}
