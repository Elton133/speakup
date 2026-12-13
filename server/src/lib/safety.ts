import { Types as MongoTypes, type Types } from "mongoose";
import { ModerationCaseModel, type TargetType } from "../models/safety.ts";
import { badRequest } from "./errors.ts";
import { logger } from "./logger.ts";
import { moderateText, rules, type ModerationContext, type ModerationResult } from "./moderation.ts";
import { notify } from "./notify.ts";
import { PostModel } from "../models/post.ts";
import { hideTarget } from "../modules/reports/targets.ts";

/** Categories that put a case at the front of the queue. */
const URGENT = new Set(["sexual_minors", "grooming", "self_harm", "violence"]);

/** Opens (or adds to) the review case for a target. Never throws. */
export async function openCase(input: {
  targetType: TargetType;
  targetId: Types.ObjectId | string;
  authorId?: Types.ObjectId | string | null;
  source: string;
  categories?: string[];
  snapshot?: string;
  reports?: number;
}) {
  try {
    const categories = input.categories ?? [];
    const priority = categories.some((c) => URGENT.has(c)) ? 10 : (input.reports ?? 0) >= 3 ? 5 : 1;
    await ModerationCaseModel.updateOne(
      { targetType: input.targetType, targetId: input.targetId, status: "open" },
      {
        $setOnInsert: {
          authorId: input.authorId ?? null,
          snapshot: (input.snapshot ?? "").slice(0, 4000),
        },
        $addToSet: { sources: input.source, categories: { $each: categories } },
        $inc: { reportCount: input.reports ?? 0 },
        $max: { priority },
      },
      { upsert: true },
    );
  } catch (err) {
    logger.error({ err }, "moderation case not opened");
  }
}

/**
 * Publish first, check after: the path for everyday content (posts, replies,
 * messages, answers, comments). A person can't review everything as it's
 * written, so it goes live at once and Claude checks it against the
 * guidelines a moment later. If it breaks them, it is taken down, a case is
 * opened for the team, and the author is told why.
 *
 * The quick rules (contact details aimed at moving people off-platform) still
 * run first, because the harm there happens in the seconds it is visible.
 *
 * Same shape as `screen()`, so callers swap one for the other.
 */
export async function screenAfterPublish(text: string, ctx: ModerationContext) {
  const quick = rules(text.trim());
  if (quick) {
    return {
      status: "held" as const,
      crisis: false,
      afterSave: (targetType: TargetType, targetId: Types.ObjectId | string) =>
        openCase({ targetType, targetId, authorId: ctx.authorId, source: "rules", categories: quick.categories, snapshot: text }),
    };
  }
  return {
    status: "live" as const,
    crisis: false,
    /** Starts the check in the background; the request doesn't wait for it. */
    afterSave: (targetType: TargetType, targetId: Types.ObjectId | string) => {
      void reviewPublished(text, ctx, targetType, targetId);
      return Promise.resolve();
    },
  };
}

const SUPPORT_TEXT =
  "It sounds like things might be hard right now. You don't have to face it alone: talking to someone can help, and free, confidential support lines are listed at findahelpline.com.";

async function reviewPublished(text: string, ctx: ModerationContext, targetType: TargetType, targetId: Types.ObjectId | string) {
  try {
    const result = await moderateText(text, ctx);
    // No model (no key yet, or an outage): it stays up; reports still apply.
    if (result.by === "fallback") return;
    const id = new MongoTypes.ObjectId(String(targetId));

    if (result.crisis) {
      if (targetType === "post") await PostModel.updateOne({ _id: id }, { $set: { crisisFlag: true } });
      await openCase({ targetType, targetId: id, authorId: ctx.authorId, source: `ai:${result.by}`, categories: ["self_harm", ...result.categories], snapshot: text });
      await notify({ userId: ctx.authorId, type: "system", text: SUPPORT_TEXT });
    }
    if (result.decision === "allow") return;

    // "block" = clearly against the guidelines: removed. "hold" = unsure:
    // hidden until someone on the team looks at the case.
    await hideTarget(targetType, id, result.decision === "block" ? "removed" : "held");
    await openCase({ targetType, targetId: id, authorId: ctx.authorId, source: `ai:${result.by}:after`, categories: result.categories, snapshot: text });
    const what = targetType === "post" ? "your post" : targetType === "comment" || targetType === "answer" ? "your reply" : "your message";
    await notify({
      userId: ctx.authorId,
      type: "moderation",
      postId: targetType === "post" ? id : null,
      text:
        result.decision === "block"
          ? `We took down ${what}: ${result.reason ?? "it breaks the community guidelines."}`
          : `We've hidden ${what} while the team takes a look. ${result.reason ?? ""}`.trim(),
    });
  } catch (err) {
    logger.error({ err, targetType, targetId: String(targetId) }, "after-publish check failed");
  }
}

/**
 * Check first, then save: for rare, high-visibility text (profile bios, a new
 * forum, circle or channel name) where a short wait is fine.
 *
 *  - block → throws a 400 with a reason the author can act on; nothing is saved.
 *  - hold  → returns `status: "held"`; the caller saves it hidden and then
 *            calls `afterSave` so a case is opened against the new id.
 *  - allow → `status: "live"`.
 *
 * `crisis` is passed back so the app can show support resources to the writer.
 */
export async function screen(text: string, ctx: ModerationContext) {
  const result: ModerationResult = await moderateText(text, ctx);
  if (result.decision === "block") {
    throw badRequest(result.reason ?? "This breaks the community guidelines.", {
      moderation: { categories: result.categories, crisis: result.crisis },
    });
  }
  const status = result.decision === "hold" ? ("held" as const) : ("live" as const);
  return {
    status,
    crisis: result.crisis,
    /** Call with the saved document's id when status is "held". */
    afterSave: (targetType: TargetType, targetId: Types.ObjectId | string) =>
      status === "held"
        ? openCase({
            targetType,
            targetId,
            authorId: ctx.authorId,
            source: `ai:${result.by}`,
            categories: result.categories,
            snapshot: text,
          })
        : Promise.resolve(),
  };
}
