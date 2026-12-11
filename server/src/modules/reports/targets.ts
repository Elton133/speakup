import type { Types } from "mongoose";
import type { TargetType } from "../../models/safety.ts";
import { PostModel } from "../../models/post.ts";
import { UserModel } from "../../models/user.ts";

/**
 * How the review queue reaches each kind of reportable thing. Every module
 * that owns user-written content registers here once, so reports, holds and
 * removals work the same for posts, forum messages, channel updates, comments
 * and daily answers without the reports module knowing their models.
 *
 * Content statuses: "live" (visible), "held" (hidden pending review),
 * "removed" (taken down). Only the author ever sees non-live content.
 */
export type Target = {
  snapshot: (id: Types.ObjectId) => Promise<{ authorId: Types.ObjectId | null; text: string } | null>;
  setStatus: (id: Types.ObjectId, status: "live" | "held" | "removed") => Promise<void>;
};

const registry = new Map<TargetType, Target>();

export function registerTarget(type: TargetType, target: Target) {
  registry.set(type, target);
}

export async function snapshotOf(type: TargetType, id: Types.ObjectId) {
  return (await registry.get(type)?.snapshot(id)) ?? null;
}

export async function hideTarget(type: TargetType, id: Types.ObjectId, status: "held" | "removed" = "held") {
  await registry.get(type)?.setStatus(id, status);
}

export async function restoreTarget(type: TargetType, id: Types.ObjectId) {
  await registry.get(type)?.setStatus(id, "live");
}

/* Built-in targets. Others register from their own modules. */

registerTarget("post", {
  snapshot: async (id) => {
    const p = await PostModel.findOne({ _id: id, deletedAt: null }).select("authorId body topic").lean();
    return p ? { authorId: p.authorId, text: [p.topic, p.body].filter(Boolean).join("\n") } : null;
  },
  setStatus: async (id, status) => {
    const before = await PostModel.findOneAndUpdate({ _id: id }, { $set: { status } }).select("status parentId").lean();
    // A reply only counts on its parent while it is live.
    if (before?.parentId && (before.status === "live") !== (status === "live")) {
      await PostModel.updateOne({ _id: before.parentId }, { $inc: { replyCount: status === "live" ? 1 : -1 } });
    }
  },
});

registerTarget("user", {
  snapshot: async (id) => {
    const u = await UserModel.findOne({ _id: id, deletedAt: null }).select("displayName bio handle").lean();
    return u ? { authorId: u._id, text: `${u.displayName} (@${u.handle})\n${u.bio}` } : null;
  },
  // A profile is not hidden by a report — accounts are handled by warn or
  // suspend on the case. Removal clears the offending profile text.
  setStatus: async (id, status) => {
    if (status === "removed") await UserModel.updateOne({ _id: id }, { $set: { bio: "" } });
  },
});
