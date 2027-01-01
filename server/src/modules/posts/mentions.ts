import { Types, trusted } from "mongoose";
import { UserModel } from "../../models/user.ts";
import { BlockModel } from "../../models/block.ts";

/** At most this many people are picked up from one post. */
export const MAX_MENTIONS = 10;

// A handle as sign-up allows it (letters, numbers, inner underscores, 3–24),
// after an "@" that doesn't follow a word character, so an email address
// (ada@example.com) or "@@x" is not a mention.
const MENTION = /(?<![A-Za-z0-9_@.])@([A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?)/g;

/** The lowercased handles "@"-mentioned in a text, first-seen order, no repeats, capped. */
export function mentionedHandles(body: string): string[] {
  const out: string[] = [];
  for (const m of body.matchAll(MENTION)) {
    const handle = m[1]!.toLowerCase();
    if (handle.length < 3 || handle.length > 24 || handle.includes("__")) continue;
    if (!out.includes(handle)) out.push(handle);
    if (out.length >= MAX_MENTIONS) break;
  }
  return out;
}

/**
 * The people a post mentions: existing, not deleted, not the author, and not
 * blocked either way with the author. Returned in the order they appear.
 */
export async function resolveMentions(body: string, authorId: string): Promise<Types.ObjectId[]> {
  const handles = mentionedHandles(body);
  if (!handles.length) return [];
  const users = await UserModel.find({ handle: trusted({ $in: handles }), deletedAt: null }).select("_id handle").lean();
  const others = users.filter((u) => String(u._id) !== authorId);
  if (!others.length) return [];
  const ids = others.map((u) => u._id);
  const blocks = await BlockModel.find({
    $or: [
      { blockerId: authorId, blockedId: trusted({ $in: ids }) },
      { blockedId: authorId, blockerId: trusted({ $in: ids }) },
    ],
  })
    .select("blockerId blockedId")
    .lean();
  const blocked = new Set(blocks.map((b) => (String(b.blockerId) === authorId ? String(b.blockedId) : String(b.blockerId))));
  const byHandle = new Map(others.filter((u) => !blocked.has(String(u._id))).map((u) => [u.handle, u._id as Types.ObjectId]));
  return handles.flatMap((h) => (byHandle.has(h) ? [byHandle.get(h)!] : []));
}
