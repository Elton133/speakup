import { Router, type Request } from "express";
import { Types, trusted } from "mongoose";
import rateLimit from "../../lib/rate-limit.ts";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { badRequest, conflict, forbidden, notFound } from "../../lib/errors.ts";
import { screenAfterPublish } from "../../lib/safety.ts";
import { BlockModel } from "../../models/block.ts";
import { UserModel, publicUser } from "../../models/user.ts";
import { DailyAnswerLikeModel, DailyAnswerModel, DailyQuestionModel } from "../../models/daily.ts";
import { registerTarget } from "../reports/targets.ts";
import { STARTER_QUESTIONS } from "./questions.ts";

/**
 * Today's question. Contract: mobile/src/api/daily.ts, plus for staff:
 *   POST /daily/questions { date: "YYYY-MM-DD", text } → 201  (schedule or replace)
 */
export const dailyRouter = Router();

export const today = () => new Date().toISOString().slice(0, 10);

/** The question for a day, created from the starter bank on first request. */
export async function questionFor(date: string) {
  const existing = await DailyQuestionModel.findOne({ date });
  if (existing) return existing;
  const index = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000) % STARTER_QUESTIONS.length;
  try {
    return await DailyQuestionModel.create({ date, text: STARTER_QUESTIONS[index]! });
  } catch (err) {
    // Two first requests raced; the other one created it.
    if ((err as { code?: number }).code === 11000) return (await DailyQuestionModel.findOne({ date }))!;
    throw err;
  }
}

async function resolveQuestion(id: unknown) {
  if (id === "today") return questionFor(today());
  if (typeof id !== "string" || !Types.ObjectId.isValid(id)) throw badRequest("Invalid question id.");
  const q = await DailyQuestionModel.findById(id);
  if (!q) throw notFound("That question does not exist.");
  return q;
}

type AnswerRow = { _id: Types.ObjectId; authorId: Types.ObjectId; body: string; likes: number; createdAt: Date };

async function serializeAnswers(rows: AnswerRow[], viewerId?: string) {
  if (!rows.length) return [];
  const [users, liked] = await Promise.all([
    UserModel.find({ _id: trusted({ $in: rows.map((r) => r.authorId) }), deletedAt: null }),
    viewerId
      ? DailyAnswerLikeModel.find({ userId: viewerId, answerId: trusted({ $in: rows.map((r) => r._id) }) }).lean()
      : Promise.resolve([]),
  ]);
  const byId = new Map(users.map((u) => [String(u._id), publicUser(u)]));
  const likedSet = new Set(liked.map((l) => String(l.answerId)));
  return rows
    .map((r) => {
      const author = byId.get(String(r.authorId));
      return author
        ? { id: String(r._id), author, body: r.body, createdAt: r.createdAt.toISOString(), likes: r.likes, viewerLiked: likedSet.has(String(r._id)) }
        : null;
    })
    .filter(Boolean);
}

function serializeQuestion(q: { _id: Types.ObjectId; text: string; date: string; answerCount: number }) {
  return { id: String(q._id), text: q.text, date: q.date, answerCount: q.answerCount };
}

dailyRouter.get(
  "/question",
  optionalAuth,
  handler(async (req, res) => {
    const q = await questionFor(today());
    const mine = req.userId ? await DailyAnswerModel.findOne({ questionId: q._id, authorId: req.userId }).lean() : null;
    res.json({ question: serializeQuestion(q), myAnswer: mine ? (await serializeAnswers([mine], req.userId))[0] ?? null : null });
  }),
);

dailyRouter.get(
  "/question/:id/answers",
  optionalAuth,
  handler(async (req: Request, res) => {
    const q = await resolveQuestion(req.params.id);
    const { cursor } = z.object({ cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional() }).parse(req.query);
    const blocks = req.userId ? await BlockModel.find({ $or: [{ blockerId: req.userId }, { blockedId: req.userId }] }).lean() : [];
    const hidden = blocks.map((b) => (String(b.blockerId) === req.userId ? b.blockedId : b.blockerId));
    const limit = 30;
    const rows = await DailyAnswerModel.find({
      questionId: q._id,
      status: "live",
      ...(hidden.length ? { authorId: trusted({ $nin: hidden }) } : {}),
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = rows.slice(0, limit);
    res.json({ answers: await serializeAnswers(page, req.userId), nextCursor: rows.length > limit ? String(page.at(-1)?._id) : null });
  }),
);

const answerLimit = rateLimit({ windowMs: 60_000, limit: 5, standardHeaders: "draft-7", legacyHeaders: false });

dailyRouter.post(
  "/question/:id/answers",
  answerLimit,
  requireAuth,
  handler(async (req, res) => {
    const q = await resolveQuestion(req.params.id);
    // Only today's question takes answers; older ones are read-only.
    if (q.date !== today()) throw badRequest("That question has closed. Today's is open.");
    const { body } = z.object({ body: z.string().trim().min(1).max(280) }).parse(req.body);
    const check = await screenAfterPublish(body, { kind: "answer", authorId: req.userId!, youthAudience: true });
    let answer;
    try {
      answer = await DailyAnswerModel.create({ questionId: q._id, authorId: req.userId, body, status: check.status });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) throw conflict("You already answered today's question.");
      throw err;
    }
    await check.afterSave("answer", answer._id);
    if (check.status === "live") await DailyQuestionModel.updateOne({ _id: q._id }, { $inc: { answerCount: 1 } });
    const [out] = await serializeAnswers([answer.toObject()], req.userId);
    res.status(201).json({ answer: out, moderation: { status: check.status, crisis: check.crisis } });
  }),
);

function answerId(value: unknown) {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest("Invalid answer id.");
  return new Types.ObjectId(value);
}

dailyRouter.post(
  "/answers/:id/like",
  requireAuth,
  handler(async (req, res) => {
    const id = answerId(req.params.id);
    if (!(await DailyAnswerModel.exists({ _id: id, status: "live" }))) throw notFound("That answer is no longer here.");
    const r = await DailyAnswerLikeModel.updateOne({ answerId: id, userId: req.userId }, { $setOnInsert: { answerId: id, userId: req.userId } }, { upsert: true });
    if (r.upsertedCount) await DailyAnswerModel.updateOne({ _id: id }, { $inc: { likes: 1 } });
    res.status(204).end();
  }),
);

dailyRouter.delete(
  "/answers/:id/like",
  requireAuth,
  handler(async (req, res) => {
    const id = answerId(req.params.id);
    const r = await DailyAnswerLikeModel.deleteOne({ answerId: id, userId: req.userId });
    if (r.deletedCount) await DailyAnswerModel.updateOne({ _id: id }, { $inc: { likes: -1 } });
    res.status(204).end();
  }),
);

dailyRouter.post(
  "/questions",
  requireAuth,
  handler(async (req, res) => {
    const staff = await UserModel.findById(req.userId).select("role").lean();
    if (staff?.role !== "moderator" && staff?.role !== "admin") throw forbidden();
    const { date, text } = z
      .object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), text: z.string().trim().min(5).max(200) })
      .parse(req.body);
    const q = await DailyQuestionModel.findOneAndUpdate({ date }, { $set: { text } }, { upsert: true, returnDocument: "after" });
    res.status(201).json({ question: serializeQuestion(q) });
  }),
);

registerTarget("answer", {
  snapshot: async (id) => {
    const a = await DailyAnswerModel.findOne({ _id: id }).select("authorId body").lean();
    return a ? { authorId: a.authorId, text: a.body } : null;
  },
  setStatus: async (id, status) => {
    const before = await DailyAnswerModel.findOneAndUpdate({ _id: id }, { $set: { status } }).lean();
    if (before && before.status === "live" && status !== "live") {
      await DailyQuestionModel.updateOne({ _id: before.questionId }, { $inc: { answerCount: -1 } });
    } else if (before && before.status !== "live" && status === "live") {
      await DailyQuestionModel.updateOne({ _id: before.questionId }, { $inc: { answerCount: 1 } });
    }
  },
});
