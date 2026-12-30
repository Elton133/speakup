"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./forooms-api";
import { uploadImage } from "./media";

/**
 * Stickers on the website, the same as the app (mobile/src/components/
 * stickers.tsx and mobile/src/api/stickers.ts): the Forooms pack (drawn from
 * text, ids must match STICKER_IDS on the server), Google's animated Noto
 * emoji, GIPHY search through our server, and your own tray.
 */
export type PackSticker = { id: string; text: string; bg: string; fg: string; tilt: number; meaning: string };

export const STICKERS: PackSticker[] = [
  { id: "chale", text: "chale!", bg: "#EC5800", fg: "#FFF4E8", tilt: -6, meaning: "friend" },
  { id: "ei", text: "ei!", bg: "#FFD23F", fg: "#2A1A00", tilt: 5, meaning: "surprise" },
  { id: "akwaaba", text: "akwaaba", bg: "#1E8C5A", fg: "#FFE66B", tilt: -3, meaning: "welcome" },
  { id: "medaase", text: "medaase", bg: "#7B4BFF", fg: "#FFFFFF", tilt: 4, meaning: "thank you" },
  { id: "ayekoo", text: "ayekoo!", bg: "#D9485F", fg: "#FFF0F2", tilt: -5, meaning: "well done" },
  { id: "abeg", text: "abeg", bg: "#2D6CDF", fg: "#FFFFFF", tilt: 6, meaning: "please" },
  { id: "we-move", text: "we move", bg: "#111111", fg: "#EC5800", tilt: -4, meaning: "keep going" },
  { id: "sharp-sharp", text: "sharp sharp", bg: "#00A6A6", fg: "#FFFFFF", tilt: 3, meaning: "right away" },
  { id: "small-small", text: "small small", bg: "#F4E3C1", fg: "#5A3A12", tilt: -6, meaning: "slowly" },
  { id: "eish", text: "eish", bg: "#3A3A3A", fg: "#FFFFFF", tilt: 5, meaning: "oh no" },
  { id: "oh-boy", text: "oh boy", bg: "#FF8A3D", fg: "#2A1100", tilt: -3, meaning: "wow" },
  { id: "hwe", text: "hwɛ!", bg: "#C1E84B", fg: "#1D2A00", tilt: 4, meaning: "look" },
  { id: "eye-ye", text: "ɛyɛ", bg: "#2E7D32", fg: "#E8FFD9", tilt: -4, meaning: "it's fine" },
  { id: "chop-life", text: "chop life", bg: "#FFB300", fg: "#2A1700", tilt: 5, meaning: "enjoy" },
  { id: "no-wahala", text: "no wahala", bg: "#0B6E4F", fg: "#FFFFFF", tilt: -5, meaning: "no problem" },
  { id: "god-dey", text: "God dey", bg: "#FFF3D6", fg: "#6B3E00", tilt: 3, meaning: "God is there" },
  { id: "ebei", text: "ebei!", bg: "#B5179E", fg: "#FFE3F6", tilt: -6, meaning: "what!?" },
  { id: "herh", text: "herh!", bg: "#F72585", fg: "#FFFFFF", tilt: 4, meaning: "hey!" },
  { id: "omo", text: "omo", bg: "#3A0CA3", fg: "#FFD166", tilt: -3, meaning: "wow" },
  { id: "on-god", text: "on God", bg: "#1B1B1B", fg: "#FFD23F", tilt: 5, meaning: "for real" },
  { id: "me-nso", text: "me nso", bg: "#4CC9F0", fg: "#012A36", tilt: -4, meaning: "me too" },
  { id: "how-far", text: "how far?", bg: "#E63946", fg: "#FFFFFF", tilt: 3, meaning: "what's up" },
  { id: "make-we-go", text: "make we go", bg: "#06D6A0", fg: "#003326", tilt: -5, meaning: "let's go" },
  { id: "yoo", text: "yoo", bg: "#FFFFFF", fg: "#111111", tilt: 6, meaning: "okay" },
  { id: "ampa", text: "ampa", bg: "#8D5524", fg: "#FFE8D1", tilt: -3, meaning: "true" },
  { id: "ete-sen", text: "ɛte sɛn?", bg: "#118AB2", fg: "#FFFFFF", tilt: 4, meaning: "how is it?" },
  { id: "wo-ho-ye-fe", text: "wo ho yɛ fɛ", bg: "#FF5D8F", fg: "#FFFFFF", tilt: -5, meaning: "you're beautiful" },
  { id: "me-do-wo", text: "me dɔ wo", bg: "#C1121F", fg: "#FFE5E5", tilt: 4, meaning: "I love you" },
];

const packById = new Map(STICKERS.map((s) => [s.id, s]));
export const packSticker = (id: string): PackSticker => packById.get(id) ?? { id, text: id, bg: "#333", fg: "#fff", tilt: 0, meaning: "" };

/** Google's animated Noto emoji (CC BY 4.0): a small still in the picker, the animation once sent. */
export const EMOJI: { cp: string; name: string }[] = [
  ["1f602", "tears of joy"], ["1f923", "rolling on the floor"], ["1f600", "grinning"], ["1f60a", "smiling"], ["1f60d", "heart eyes"],
  ["1f970", "in love"], ["1f618", "kiss"], ["1f60e", "cool"], ["1f929", "star struck"], ["1f973", "party"],
  ["1f97a", "pleading"], ["1f62d", "crying"], ["1f621", "angry"], ["1f631", "scream"], ["1f914", "thinking"],
  ["1f644", "eye roll"], ["1f62c", "grimace"], ["1f634", "sleeping"], ["1f92f", "mind blown"], ["1f480", "skull"],
  ["1f47b", "ghost"], ["1f525", "fire"], ["2764_fe0f", "heart"], ["1f494", "broken heart"], ["1f4af", "hundred"],
  ["1f389", "party popper"], ["1f38a", "confetti"], ["1f44f", "clapping"], ["1f64f", "praying"], ["1f44b", "waving"],
  ["1f44d", "thumbs up"], ["1f44e", "thumbs down"], ["1f64c", "raised hands"], ["1f4aa", "strong"], ["1f91d", "handshake"],
  ["1f440", "eyes"], ["1f648", "see no evil"], ["1f60f", "smirk"], ["1f605", "sweat smile"], ["1f607", "angel"],
  ["1f608", "devil"], ["1f911", "money mouth"], ["1f924", "drooling"], ["1f92d", "giggle"], ["1f92b", "shush"],
  ["1f971", "yawn"], ["1f976", "cold"], ["1f975", "hot"], ["1f922", "sick"], ["1f4a9", "poop"],
  ["1f308", "rainbow"], ["2728", "sparkles"], ["1f31f", "glowing star"], ["1f680", "rocket"], ["1f3b6", "music"],
  ["1f3c6", "trophy"], ["1f381", "gift"], ["1f382", "birthday cake"], ["1f37b", "cheers"], ["1f4b8", "money"],
  ["263a_fe0f", "smiling face"], ["1f917", "hug"], ["1f62e", "surprised"], ["1f628", "fearful"],
].map(([cp, name]) => ({ cp: cp!, name: name! }));

const EMOJI_BASE = "https://fonts.gstatic.com/s/e/notoemoji/latest";
export const emojiStill = (cp: string) => `${EMOJI_BASE}/${cp}/emoji.svg`;
export const emojiAnimated = (cp: string) => `${EMOJI_BASE}/${cp}/512.webp`;

export type GiphyItem = { id: string; title: string; url: string; preview: string; width: number; height: number };
export type SavedSticker = { id: string; url: string; source: "custom" | "giphy" | "emoji"; width: number | null; height: number | null };

/** GIPHY stickers or GIFs: trending, or a search. 503 (with a message) until the server has a GIPHY key. */
export function useGiphy(type: "stickers" | "gifs", q: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: ["giphy", type, q.trim().toLowerCase()],
    queryFn: ({ pageParam }: { pageParam: number }) =>
      api<{ items: GiphyItem[]; nextOffset: number | null }>(`/stickers/giphy?type=${type}&q=${encodeURIComponent(q.trim())}&offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
  });
}

export function useMyStickers(enabled = true) {
  return useQuery({ queryKey: ["stickers", "mine"], queryFn: () => api<{ stickers: SavedSticker[] }>("/stickers/mine"), select: (d) => d.stickers, enabled });
}

export function useSaveSticker() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { url: string; source: SavedSticker["source"]; width?: number | null; height?: number | null }) =>
      api<{ sticker: SavedSticker }>("/stickers", { method: "POST", json: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["stickers", "mine"] }),
  });
}

export function useRemoveSticker() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/stickers/${id}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["stickers", "mine"] }),
  });
}

/** Makes a sticker from a picture (cropped square, 512px WebP) and saves it to your tray. */
export async function makeSticker(file: Blob) {
  const out = await uploadImage(file, "sticker");
  return api<{ sticker: SavedSticker }>("/stickers", { method: "POST", json: { url: out.url, source: "custom", width: out.width, height: out.height } });
}
