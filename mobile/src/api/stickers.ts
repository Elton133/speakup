import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { uploadFile } from "@/api/media";
import { api } from "@/lib/api-client";

/**
 * Stickers beyond the Forooms pack (server: modules/stickers): GIPHY search,
 * and your own tray of stickers you made or saved from chats.
 */
export type GiphyItem = { id: string; title: string; url: string; preview: string; width: number; height: number };
export type SavedSticker = { id: string; url: string; source: "custom" | "giphy" | "emoji"; width: number | null; height: number | null };

const keys = { giphy: (type: string, q: string) => ["giphy", type, q] as const, mine: ["stickers", "mine"] as const };

/** GIPHY stickers or GIFs: trending, or a search. Pages as you scroll. */
export function useGiphy(type: "stickers" | "gifs", q: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: keys.giphy(type, q.trim().toLowerCase()),
    queryFn: ({ pageParam }: { pageParam: number }) =>
      api<{ items: GiphyItem[]; nextOffset: number | null }>("/stickers/giphy", { params: { type, q: q.trim(), offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    enabled,
    staleTime: 10 * 60_000,
    retry: (count, error) => count < 1 && !(error instanceof Error && /isn't set up/.test(error.message)),
  });
}

export function useMyStickers(enabled = true) {
  return useQuery({ queryKey: keys.mine, queryFn: () => api<{ stickers: SavedSticker[] }>("/stickers/mine"), select: (d) => d.stickers, enabled });
}

/** Save a sticker you saw in a chat (or one you just made) to your tray. */
export function useSaveSticker() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { url: string; source: SavedSticker["source"]; width?: number | null; height?: number | null }) =>
      api<{ sticker: SavedSticker }>("/stickers", { method: "POST", data: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.mine }),
  });
}

export function useRemoveSticker() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/stickers/${id}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.mine }),
  });
}

/** Turns a square crop of a photo into a small sticker file and uploads it. */
export async function uploadStickerImage(uri: string) {
  const image = await ImageManipulator.manipulate(uri).resize({ width: 512, height: 512 }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.WEBP, compress: 0.82 });
  const url = await uploadFile({ uri: saved.uri, purpose: "sticker", contentType: "image/webp" });
  return { url, width: 512, height: 512 };
}

/**
 * Google's animated Noto emoji (CC BY 4.0). The picker shows the small still
 * version; a sent sticker plays the animation.
 */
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
