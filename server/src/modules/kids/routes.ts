import { Router, type NextFunction, type Request, type Response } from "express";
import { createHash } from "node:crypto";
import { Types } from "mongoose";
import rateLimit from "../../lib/rate-limit.ts";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { HttpError, badRequest, forbidden, notFound } from "../../lib/errors.ts";
import { UserModel, ageGroupOf } from "../../models/user.ts";
import { KidsItemModel, KidsProgressModel } from "../../models/kids.ts";
import { BADGES, STARTER } from "./content.ts";
import { decideConsent, requestParentConsent, verifyConsentWebhook } from "./consent.ts";

/**
 * The kids space (under 13). Contract: mobile/src/api/ages.ts.
 *
 *   POST /kids/parent-consent { parentEmail }   → 204   (kids; resend or change the grown-up)
 *   GET  /kids/today                            → KidsToday   (kids with consent)
 *   POST /kids/progress { itemId, stars }       → 204   (idempotent per item per day)
 *
 * Parent-facing, no account needed (the emailed link):
 *   GET  /kids/consent/:token                   → { childName }
 *   POST /kids/consent/:token { approve }       → 204
 */
export const kidsRouter = Router();

const day = () => new Date().toISOString().slice(0, 10);

async function requireKid(req: Request, _res: Response, next: NextFunction) {
  const user = await UserModel.findById(req.userId).select("birthYear parentConsent parentEmail displayName").lean();
  if (!user || ageGroupOf(user) !== "kids") return next(forbidden("This space is for kids accounts."));
  (req as Request & { kid?: typeof user }).kid = user;
  next();
}

/* ------------------------------------------------------------- consent ---- */

const consentLimit = rateLimit({ windowMs: 60 * 60_000, limit: 3, standardHeaders: "draft-7", legacyHeaders: false });

kidsRouter.post(
  "/parent-consent",
  consentLimit,
  requireAuth,
  requireKid,
  handler(async (req, res) => {
    const { parentEmail } = z.object({ parentEmail: z.email() }).parse(req.body);
    const user = await UserModel.findById(req.userId);
    if (!user) throw notFound();
    if (user.parentConsent?.status === "approved") return res.status(204).end();
    if (parentEmail.toLowerCase() === user.email) throw badRequest("Use a grown-up's email, not your own.");
    user.parentEmail = parentEmail.toLowerCase();
    await user.save();
    await requestParentConsent(user);
    res.status(204).end();
  }),
);

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{20,64}$/);

// Before /consent/:token, which would otherwise match "webhook" as a token.
/** The verifiable consent provider's callback (CONSENT_PROVIDER=provider). */
kidsRouter.post(
  "/consent/webhook",
  handler(async (req, res) => {
    const raw = (req as unknown as { rawBody?: Buffer }).rawBody;
    if (!raw || !verifyConsentWebhook(req.get("x-consent-signature"), raw)) {
      throw new HttpError(401, "Bad signature.", "bad_signature");
    }
    const { reference, decision } = z
      .object({ reference: z.string().min(20).max(64), decision: z.enum(["approved", "denied"]) })
      .parse(req.body);
    await decideConsent(reference, decision === "approved");
    // Always 204: the provider should not learn whether a reference exists.
    res.status(204).end();
  }),
);

kidsRouter.get(
  "/consent/:token",
  handler(async (req, res) => {
    const token = tokenSchema.safeParse(req.params.token);
    if (!token.success) throw notFound("That link doesn't work.");
    
    const user = await UserModel.findOne({
      "parentConsent.tokenHash": createHash("sha256").update(token.data).digest("hex"),
      "parentConsent.status": "pending",
    })
      .select("displayName")
      .lean();
    if (!user) throw notFound("That link has already been used or doesn't work.");
    res.json({ childName: user.displayName });
  }),
);

kidsRouter.post(
  "/consent/:token",
  handler(async (req, res) => {
    const token = tokenSchema.safeParse(req.params.token);
    if (!token.success) throw notFound("That link doesn't work.");
    const { approve } = z.object({ approve: z.boolean() }).parse(req.body);
    const name = await decideConsent(token.data, approve);
    if (!name) throw notFound("That link has already been used or doesn't work.");
    res.status(204).end();
  }),
);

/* --------------------------------------------------------------- today ---- */

type Item = { itemId: string; type: string; data: Record<string, unknown> };

/** Today's infographic, story and quiz: rotates through active items by day. */
async function todaysItems() {
  const dayIndex = Math.floor(Date.now() / 86_400_000);
  const pick = async (type: "infographic" | "story" | "quiz") => {
    const items = await KidsItemModel.find({ type, active: true }).sort({ order: 1, _id: 1 }).lean<Item[]>();
    return items.length ? items[dayIndex % items.length]! : null;
  };
  const [infographic, story, quiz] = await Promise.all([pick("infographic"), pick("story"), pick("quiz")]);
  if (!infographic || !story || !quiz) throw new HttpError(503, "Today's adventure isn't ready yet.", "kids_content_missing");
  return { infographic, story, quiz };
}

function maxStars(item: Item) {
  const d = item.data as { stars?: number; starsPerQuestion?: number; questions?: unknown[] };
  return item.type === "quiz" ? (d.starsPerQuestion ?? 1) * (d.questions?.length ?? 0) : (d.stars ?? 1);
}

function requireConsent(req: Request) {
  const kid = (req as Request & { kid?: { parentConsent?: { status?: string } } }).kid;
  if (kid?.parentConsent?.status !== "approved") {
    throw new HttpError(403, "A grown-up needs to say yes first.", "parent_approval_pending");
  }
}

kidsRouter.get(
  "/today",
  requireAuth,
  requireKid,
  handler(async (req, res) => {
    requireConsent(req);
    const items = await todaysItems();
    const [todayRows, totals, byType] = await Promise.all([
      KidsProgressModel.find({ userId: req.userId, day: day() }).select("itemId").lean(),
      KidsProgressModel.aggregate<{ stars: number; count: number }>([
        { $match: { userId: new Types.ObjectId(req.userId) } },
        { $group: { _id: null, stars: { $sum: "$stars" }, count: { $sum: 1 } } },
      ]),
      KidsProgressModel.aggregate<{ _id: string; n: number }>([
        { $match: { userId: new Types.ObjectId(req.userId) } },
        { $group: { _id: "$type", n: { $sum: 1 } } },
      ]),
    ]);
    const stars = totals[0]?.stars ?? 0;
    const done = Object.fromEntries(byType.map((t) => [t._id, t.n])) as Record<string, number>;
    const earned: Record<string, boolean> = {
      "first-star": stars > 0,
      noticer: (done.infographic ?? 0) > 0,
      "kind-heart": (done.story ?? 0) > 0,
      "quiz-whiz": (done.quiz ?? 0) > 0,
      brave: (totals[0]?.count ?? 0) >= 3,
    };
    res.json({
      date: day(),
      stars,
      badges: BADGES.map((b) => ({ ...b, earned: Boolean(earned[b.id]) })),
      completed: todayRows.map((r) => r.itemId),
      infographic: items.infographic.data,
      story: items.story.data,
      quiz: items.quiz.data,
    });
  }),
);

kidsRouter.post(
  "/progress",
  requireAuth,
  requireKid,
  handler(async (req, res) => {
    requireConsent(req);
    const { itemId, stars } = z.object({ itemId: z.string().max(80), stars: z.number().int().min(0).max(50) }).parse(req.body);
    const items = await todaysItems();
    const item = [items.infographic, items.story, items.quiz].find((i) => i.itemId === itemId);
    if (!item) throw badRequest("That isn't one of today's adventures.");
    // The server decides the award: never more than the item is worth.
    const award = Math.min(stars, maxStars(item));
    await KidsProgressModel.updateOne(
      { userId: req.userId, itemId, day: day() },
      { $setOnInsert: { type: item.type, stars: award } },
      { upsert: true },
    );
    res.status(204).end();
  }),
);

/** Seeds the starter set when there is no kids content at all. Run at boot. */
export async function seedKidsContent() {
  if (await KidsItemModel.estimatedDocumentCount()) return;
  await KidsItemModel.insertMany([
    { itemId: STARTER.infographic.id, type: "infographic", data: STARTER.infographic, order: 0 },
    { itemId: STARTER.story.id, type: "story", data: STARTER.story, order: 0 },
    { itemId: STARTER.quiz.id, type: "quiz", data: STARTER.quiz, order: 0 },
  ]);
}
