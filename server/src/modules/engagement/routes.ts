import { Router } from "express";
import { notify } from "../../lib/notify.ts";
import { Types } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { badRequest, notFound } from "../../lib/errors.ts";
import { PostModel } from "../../models/post.ts";
import { isBlockedEitherWay } from "../../models/block.ts";
import { PostFeedbackModel, REACTION_TYPES, ReactionModel } from "../../models/reaction.ts";
import { recordSignal, undoSignal } from "../feed/signals.ts";
import { subjectOf } from "../feed/subject.ts";

/**
 * Engagement that is not a like or save. Contracts in mobile/src/api/:
 *
 *   POST   /posts/:id/reactions  { type }            → 204  (replaces the viewer's reaction)
 *   DELETE /posts/:id/reactions                      → 204
 *   POST   /posts/:id/feedback   { signal: more|less } → 204
 *   DELETE /posts/:id/feedback                       → 204  (undo)
 */
export const engagementRouter = Router();

function oid(value: unknown) {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest("Invalid post id.");
  return new Types.ObjectId(value);
}

async function livePost(id: Types.ObjectId, viewerId?: string) {
  const post = await PostModel.findOne({ _id: id, deletedAt: null })
    .select("authorId topic topicKey kind body media")
    .lean();
  if (!post) throw notFound("That post does not exist.");
  if (viewerId && (await isBlockedEitherWay(viewerId, String(post.authorId)))) {
    throw notFound("That post does not exist.");
  }
  return post;
}

/* ----------------------------------------------------------- reactions ---- */

engagementRouter.post(
  "/:id/reactions",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id);
    const { type } = z.object({ type: z.enum(REACTION_TYPES) }).parse(req.body);
    const post = await livePost(id, req.userId);

    // Returns the row as it was, so the counters move by exactly the change.
    const before = await ReactionModel.findOneAndUpdate(
      { userId: req.userId, postId: id },
      { $set: { type } },
      { upsert: true, returnDocument: "before" },
    ).lean();
    if (before?.type === type) return res.status(204).end();

    const inc: Record<string, number> = { [`reactionCounts.${type}`]: 1 };
    if (before) inc[`reactionCounts.${before.type}`] = -1;
    else inc["stats.reactions"] = 1;
    await PostModel.updateOne({ _id: id }, { $inc: inc });

    if (!before) {
      void recordSignal({ subject: `u:${req.userId}`, postId: id, type: "react", post });
      void notify({ userId: post.authorId, type: "reaction", actorId: req.userId, postId: id });
    }
    res.status(204).end();
  }),
);

engagementRouter.delete(
  "/:id/reactions",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id);
    const removed = await ReactionModel.findOneAndDelete({ userId: req.userId, postId: id }).lean();
    if (removed) {
      await PostModel.updateOne(
        { _id: id },
        { $inc: { [`reactionCounts.${removed.type}`]: -1, "stats.reactions": -1 } },
      );
    }
    res.status(204).end();
  }),
);

/* ------------------------------------------------------------ feedback ---- */

engagementRouter.post(
  "/:id/feedback",
  optionalAuth,
  handler(async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) throw badRequest("Missing X-Device-Id.");
    const id = oid(req.params.id);
    const { signal } = z.object({ signal: z.enum(["more", "less"]) }).parse(req.body);
    const post = await livePost(id, req.userId);

    const before = await PostFeedbackModel.findOneAndUpdate(
      { subject, postId: id },
      { $set: { signal } },
      { upsert: true, returnDocument: "before" },
    ).lean();
    if (before?.signal === signal) return res.status(204).end();
    // Switching from more to less: take back the first one's effect on the
    // post's counters before applying the new one.
    if (before) {
      await PostModel.updateOne({ _id: id }, { $inc: { [before.signal === "more" ? "stats.seeMore" : "stats.seeLess"]: -1 } });
    }
    void recordSignal({ subject, postId: id, type: signal === "more" ? "see_more" : "see_less", post });
    res.status(204).end();
  }),
);

/**
 * Undo. The post's counter goes back, and the taste delta is reversed — exact,
 * because taste updates are additive.
 */
engagementRouter.delete(
  "/:id/feedback",
  optionalAuth,
  handler(async (req, res) => {
    const subject = subjectOf(req);
    if (!subject) throw badRequest("Missing X-Device-Id.");
    const id = oid(req.params.id);
    const removed = await PostFeedbackModel.findOneAndDelete({ subject, postId: id }).lean();
    if (removed) {
      await PostModel.updateOne({ _id: id }, { $inc: { [removed.signal === "more" ? "stats.seeMore" : "stats.seeLess"]: -1 } });
      await undoSignal(subject, id, removed.signal === "more" ? "see_more" : "see_less");
    }
    res.status(204).end();
  }),
);
