import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import rateLimit from "../../lib/rate-limit.ts";
import { env } from "../../config/env.ts";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { HttpError, badRequest, notFound } from "../../lib/errors.ts";
import { logger } from "../../lib/logger.ts";
import { isEmojiUrl, isGiphyUrl } from "../../lib/message-media.ts";
import { isOwnMediaUrl } from "../media/routes.ts";
import { SavedStickerModel } from "../../models/sticker.ts";
import { UserModel, isMinor } from "../../models/user.ts";

/**
 * Stickers beyond the Forooms pack.
 *
 *   GET    /stickers/giphy?type=stickers|gifs&q=&offset= → { items, nextOffset }
 *          GIPHY search (trending without q). The key stays on the server, and
 *          the rating follows the person's age: G for under-18s, PG-13 otherwise.
 *   GET    /stickers/mine                 → { stickers }   your tray, newest first
 *   POST   /stickers { url, source, width?, height? } → { sticker }  make or save one
 *   DELETE /stickers/:id                  → 204
 */
export const stickersRouter = Router();

const searchLimit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false });
const MAX_SAVED = 200;

type GiphyImage = { url?: string; webp?: string; width?: string; height?: string };
type GiphyItem = { id: string; title?: string; images?: Record<string, GiphyImage | undefined> };
type Item = { id: string; title: string; url: string; preview: string; width: number; height: number };

// A short cache: the same searches (and trending) come up again and again, and
// a new GIPHY key allows only 100 calls an hour.
const cache = new Map<string, { at: number; value: { items: Item[]; nextOffset: number | null } }>();
const CACHE_MS = 10 * 60_000;

function toItem(g: GiphyItem): Item | null {
  const full = g.images?.fixed_width;
  const small = g.images?.fixed_width_small ?? full;
  const url = full?.webp || full?.url;
  const preview = small?.webp || small?.url || url;
  if (!url || !preview || !isGiphyUrl(url) || !isGiphyUrl(preview)) return null;
  return { id: g.id, title: g.title ?? "", url, preview, width: Number(full?.width) || 200, height: Number(full?.height) || 200 };
}

stickersRouter.get(
  "/giphy",
  searchLimit,
  requireAuth,
  handler(async (req, res) => {
    if (!env.GIPHY_API_KEY) throw new HttpError(503, "GIF search isn't set up on this server yet.", "giphy_unavailable");
    const q = z
      .object({
        type: z.enum(["stickers", "gifs"]).default("stickers"),
        q: z.string().trim().max(50).default(""),
        offset: z.coerce.number().int().min(0).max(4900).default(0),
      })
      .parse(req.query);
    const user = await UserModel.findById(req.userId).select("birthYear").lean();
    const rating = !user?.birthYear || isMinor(user) ? "g" : "pg-13";
    const key = `${q.type}|${q.q.toLowerCase()}|${q.offset}|${rating}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return res.json(hit.value);

    const params = new URLSearchParams({ api_key: env.GIPHY_API_KEY, limit: "24", offset: String(q.offset), rating, bundle: "messaging_non_clips" });
    if (q.q) params.set("q", q.q);
    const url = `https://api.giphy.com/v1/${q.type}/${q.q ? "search" : "trending"}?${params}`;
    const r = await fetch(url).catch(() => null);
    if (!r?.ok) {
      logger.warn({ status: r?.status }, "giphy request failed");
      throw new HttpError(502, "GIF search isn't answering right now. Try again in a moment.", "giphy_failed");
    }
    const body = (await r.json()) as { data?: GiphyItem[]; pagination?: { total_count?: number; count?: number; offset?: number } };
    const items = (body.data ?? []).map(toItem).filter((i): i is Item => Boolean(i));
    const p = body.pagination;
    const next = p && p.offset !== undefined && p.count !== undefined && p.total_count !== undefined && p.offset + p.count < p.total_count ? p.offset + p.count : null;
    const value = { items, nextOffset: next };
    cache.set(key, { at: Date.now(), value });
    if (cache.size > 2000) cache.clear();
    res.json(value);
  }),
);

function serialize(s: { _id: unknown; url: string; source: string; width?: number | null; height?: number | null }) {
  return { id: String(s._id), url: s.url, source: s.source, width: s.width ?? null, height: s.height ?? null };
}

stickersRouter.get(
  "/mine",
  requireAuth,
  handler(async (req, res) => {
    const rows = await SavedStickerModel.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(MAX_SAVED).lean();
    res.json({ stickers: rows.map(serialize) });
  }),
);

const saveSchema = z
  .object({
    url: z.url({ protocol: /^https$/ }).max(2048),
    source: z.enum(["custom", "giphy", "emoji"]),
    width: z.number().int().positive().max(4000).nullish(),
    height: z.number().int().positive().max(4000).nullish(),
  })
  .refine((v) => (v.source === "giphy" ? isGiphyUrl(v.url) : v.source === "emoji" ? isEmojiUrl(v.url) : isOwnMediaUrl(v.url)), "That sticker can't be saved.");

stickersRouter.post(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const input = saveSchema.parse(req.body);
    const count = await SavedStickerModel.countDocuments({ userId: req.userId });
    if (count >= MAX_SAVED) throw badRequest(`You can keep up to ${MAX_SAVED} stickers. Remove some to save more.`);
    const saved = await SavedStickerModel.findOneAndUpdate(
      { userId: req.userId, url: input.url },
      { $setOnInsert: { userId: req.userId, url: input.url, source: input.source, width: input.width ?? null, height: input.height ?? null } },
      { upsert: true, returnDocument: "after" },
    ).lean();
    res.status(201).json({ sticker: serialize(saved!) });
  }),
);

stickersRouter.delete(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    if (!Types.ObjectId.isValid(String(req.params.id))) throw badRequest("Invalid sticker.");
    const r = await SavedStickerModel.deleteOne({ _id: req.params.id, userId: req.userId });
    if (!r.deletedCount) throw notFound("That sticker isn't in your tray.");
    res.status(204).end();
  }),
);
