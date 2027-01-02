/**
 * The art cards text posts wear, the same set as the app (mobile/src/theme/
 * cards.ts) and in the same order, so a post looks the same everywhere. Keep
 * the ids in step with POST_CARDS on the server (models/post.ts).
 */
export type Card = { id: string; name: string; image: string; bg: string; fg: string };

export const POST_CARDS: Card[] = [
  { id: "red-1", name: "red 1", image: "/cards/red-1.jpg", bg: "#3C1C1C", fg: "#FFFFFF" },
  { id: "red-2", name: "red 2", image: "/cards/red-2.jpg", bg: "#46201C", fg: "#FFFFFF" },
  { id: "red-3", name: "red 3", image: "/cards/red-3.jpg", bg: "#42211D", fg: "#FFFFFF" },
  { id: "red-4", name: "red 4", image: "/cards/red-4.jpg", bg: "#3E1F1D", fg: "#FFFFFF" },
  { id: "orange-1", name: "orange 1", image: "/cards/orange-1.jpg", bg: "#33231E", fg: "#FFFFFF" },
  { id: "orange-2", name: "orange 2", image: "/cards/orange-2.jpg", bg: "#45241C", fg: "#FFFFFF" },
  { id: "orange-3", name: "orange 3", image: "/cards/orange-3.jpg", bg: "#3B231E", fg: "#FFFFFF" },
  { id: "orange-4", name: "orange 4", image: "/cards/orange-4.jpg", bg: "#3A231D", fg: "#FFFFFF" },
  { id: "yellow-1", name: "yellow 1", image: "/cards/yellow-1.jpg", bg: "#383320", fg: "#FFFFFF" },
  { id: "yellow-2", name: "yellow 2", image: "/cards/yellow-2.jpg", bg: "#3C361F", fg: "#FFFFFF" },
  { id: "yellow-3", name: "yellow 3", image: "/cards/yellow-3.jpg", bg: "#453D1C", fg: "#FFFFFF" },
  { id: "yellow-4", name: "yellow 4", image: "/cards/yellow-4.jpg", bg: "#312D1E", fg: "#FFFFFF" },
  { id: "green-1", name: "green 1", image: "/cards/green-1.jpg", bg: "#1B5D23", fg: "#FFFFFF" },
  { id: "green-2", name: "green 2", image: "/cards/green-2.jpg", bg: "#13711C", fg: "#FFFFFF" },
  { id: "green-3", name: "green 3", image: "/cards/green-3.jpg", bg: "#186E22", fg: "#FFFFFF" },
  { id: "green-4", name: "green 4", image: "/cards/green-4.jpg", bg: "#158D22", fg: "#FFFFFF" },
  { id: "blue-1", name: "blue 1", image: "/cards/blue-1.jpg", bg: "#1E2633", fg: "#FFFFFF" },
  { id: "blue-2", name: "blue 2", image: "/cards/blue-2.jpg", bg: "#1E2538", fg: "#FFFFFF" },
  { id: "blue-3", name: "blue 3", image: "/cards/blue-3.jpg", bg: "#1E2836", fg: "#FFFFFF" },
  { id: "blue-4", name: "blue 4", image: "/cards/blue-4.jpg", bg: "#1F242A", fg: "#FFFFFF" },
  { id: "purple-1", name: "purple 1", image: "/cards/purple-1.jpg", bg: "#39203A", fg: "#FFFFFF" },
  { id: "purple-2", name: "purple 2", image: "/cards/purple-2.jpg", bg: "#562458", fg: "#FFFFFF" },
  { id: "purple-3", name: "purple 3", image: "/cards/purple-3.jpg", bg: "#672869", fg: "#FFFFFF" },
  { id: "purple-4", name: "purple 4", image: "/cards/purple-4.jpg", bg: "#6E2571", fg: "#FFFFFF" },
  { id: "gray-1", name: "gray 1", image: "/cards/gray-1.jpg", bg: "#262626", fg: "#FFFFFF" },
  { id: "gray-2", name: "gray 2", image: "/cards/gray-2.jpg", bg: "#333333", fg: "#FFFFFF" },
  { id: "gray-3", name: "gray 3", image: "/cards/gray-3.jpg", bg: "#2F2F2F", fg: "#FFFFFF" },
  { id: "gray-4", name: "gray 4", image: "/cards/gray-4.jpg", bg: "#232323", fg: "#FFFFFF" },
  { id: "lagoon", name: "lagoon", image: "/cards/lagoon.jpg", bg: "#226F5B", fg: "#FFFFFF" },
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
