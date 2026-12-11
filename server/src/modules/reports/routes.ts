import { Router, type NextFunction, type Request, type Response } from "express";
import { Types, trusted } from "mongoose";
import rateLimit from "../../lib/rate-limit.ts";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { badRequest, forbidden, notFound } from "../../lib/errors.ts";
import { openCase } from "../../lib/safety.ts";
import { ModerationCaseModel, ReportModel, TARGET_TYPES } from "../../models/safety.ts";
import { PostModel } from "../../models/post.ts";
import { UserModel } from "../../models/user.ts";
import { SessionModel } from "../../models/session.ts";
import { recordSignal } from "../feed/signals.ts";
import { hideTarget, restoreTarget, snapshotOf } from "./targets.ts";

/**
 * Reports and the review queue.
 *
 *   POST /reports { targetType, targetId, reason, note? }       → 201
 *   GET  /reports/queue?status=open                              → { cases }      (moderators)
 *   POST /reports/cases/:id/resolve { action, note? }            → { case }       (moderators)
 *        action: "dismiss" | "remove" | "warn" | "suspend" (suspend: admins only)
 *
 * A report never reveals the reporter to the person reported.
 */
export const reportsRouter = Router();

/** Reasons that hide the content straight away, before a person has looked. */
const URGENT_REASONS = /sexual|minor|child|self-harm|suicide|groom|threat|violence/i;
/** Distinct reporters after which content is hidden pending review. */
const HIDE_AFTER = 3;

const reportLimit = rateLimit({ windowMs: 60 * 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });

const reportSchema = z.object({
  targetType: z.enum(TARGET_TYPES),
  targetId: z.string().refine((v) => Types.ObjectId.isValid(v), "Invalid id."),
  reason: z.string().trim().min(1).max(60),
  note: z.string().trim().max(500).optional(),
});

reportsRouter.post(
  "/",
  reportLimit,
  requireAuth,
  handler(async (req, res) => {
    const input = reportSchema.parse(req.body);
    const targetId = new Types.ObjectId(input.targetId);
    const target = await snapshotOf(input.targetType, targetId);
    if (!target) throw notFound("That no longer exists.");
    if (target.authorId && String(target.authorId) === req.userId) throw badRequest("You can't report your own content.");

    const result = await ReportModel.updateOne(
      { reporterId: req.userId, targetType: input.targetType, targetId },
      { $setOnInsert: { reason: input.reason, note: input.note ?? "" } },
      { upsert: true },
    );
    // A repeat report by the same person changes nothing.
    if (result.upsertedCount === 0) return res.status(201).json({ ok: true });

    const urgent = URGENT_REASONS.test(input.reason);
    const reporters = await ReportModel.countDocuments({ targetType: input.targetType, targetId });
    await openCase({
      targetType: input.targetType,
      targetId,
      authorId: target.authorId,
      source: "report",
      categories: urgent ? ["urgent_report"] : [],
      snapshot: target.text,
      reports: 1,
    });
    if (urgent) await ModerationCaseModel.updateOne({ targetType: input.targetType, targetId, status: "open" }, { $max: { priority: 10 } });
    if (urgent || reporters >= HIDE_AFTER) await hideTarget(input.targetType, targetId);

    // Reporting a post also teaches the reporter's feed to steer away from it.
    if (input.targetType === "post") void recordSignal({ subject: `u:${req.userId}`, postId: targetId, type: "report" });

    res.status(201).json({ ok: true });
  }),
);

/* -------------------------------------------------------------- queue ---- */

async function requireStaff(req: Request, _res: Response, next: NextFunction) {
  const user = await UserModel.findById(req.userId).select("role").lean();
  if (!user || (user.role !== "moderator" && user.role !== "admin")) return next(forbidden());
  (req as Request & { staffRole?: string }).staffRole = user.role;
  next();
}

reportsRouter.get(
  "/queue",
  requireAuth,
  requireStaff,
  handler(async (req, res) => {
    const { status } = z.object({ status: z.enum(["open", "actioned", "dismissed"]).default("open") }).parse(req.query);
    const cases = await ModerationCaseModel.find({ status })
      .sort(status === "open" ? { priority: -1, createdAt: 1 } : { resolvedAt: -1 })
      .limit(100)
      .lean();
    const authors = await UserModel.find({ _id: trusted({ $in: cases.flatMap((c) => (c.authorId ? [c.authorId] : [])) }) })
      .select("displayName handleDisplay standing")
      .lean();
    const byId = new Map(authors.map((a) => [String(a._id), a]));
    res.json({
      cases: cases.map((c) => {
        const a = c.authorId ? byId.get(String(c.authorId)) : undefined;
        return {
          ...c,
          id: String(c._id),
          _id: undefined,
          author: a ? { id: String(a._id), displayName: a.displayName, handle: a.handleDisplay, standing: a.standing } : null,
        };
      }),
    });
  }),
);

const resolveSchema = z.object({
  action: z.enum(["dismiss", "remove", "warn", "suspend"]),
  note: z.string().trim().max(500).optional(),
});

reportsRouter.post(
  "/cases/:id/resolve",
  requireAuth,
  requireStaff,
  handler(async (req, res) => {
    if (!Types.ObjectId.isValid(String(req.params.id))) throw badRequest("Invalid id.");
    const { action, note } = resolveSchema.parse(req.body);
    const role = (req as Request & { staffRole?: string }).staffRole;
    if (action === "suspend" && role !== "admin") throw forbidden("Only admins can suspend accounts.");

    const found = await ModerationCaseModel.findOne({ _id: req.params.id, status: "open" });
    if (!found) throw notFound("That case is already closed.");

    if (action === "dismiss") {
      await restoreTarget(found.targetType, found.targetId);
    } else {
      await hideTarget(found.targetType, found.targetId, "removed");
    }

    if ((action === "warn" || action === "suspend") && found.authorId) {
      const state = action === "suspend" ? "suspended" : "warned";
      await UserModel.updateOne(
        { _id: found.authorId },
        { $set: { "standing.state": state }, $inc: { "standing.strikes": 1 } },
      );
      // A suspension takes effect now, not when the access token expires.
      if (action === "suspend") {
        await SessionModel.updateMany({ userId: found.authorId, revokedAt: null }, { $set: { revokedAt: new Date() } });
        await PostModel.updateMany({ authorId: found.authorId, status: "live" }, { $set: { status: "held" } });
      }
    }

    found.status = action === "dismiss" ? "dismissed" : "actioned";
    found.resolution = note ? `${action}: ${note}` : action;
    found.resolvedBy = new Types.ObjectId(req.userId);
    found.resolvedAt = new Date();
    await found.save();
    res.json({ case: { ...found.toObject(), id: String(found._id), _id: undefined } });
  }),
);

/** Number of open cases; for a staff badge. */
reportsRouter.get(
  "/queue/count",
  requireAuth,
  requireStaff,
  handler(async (_req, res) => {
    const [open, urgent] = await Promise.all([
      ModerationCaseModel.countDocuments({ status: "open" }),
      ModerationCaseModel.countDocuments({ status: "open", priority: trusted({ $gte: 10 }) }),
    ]);
    res.json({ open, urgent });
  }),
);
