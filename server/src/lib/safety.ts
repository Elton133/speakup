import type { Types } from "mongoose";
import { ModerationCaseModel, type TargetType } from "../models/safety.ts";
import { badRequest } from "./errors.ts";
import { logger } from "./logger.ts";
import { moderateText, type ModerationContext, type ModerationResult } from "./moderation.ts";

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
 * The one call every write path makes before saving user text.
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
