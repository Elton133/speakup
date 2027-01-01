import { Router } from "express";
import { notify } from "../../lib/notify.ts";
import { Types, trusted } from "mongoose";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { PostModel, type PostDoc } from "../../models/post.ts";
import { LikeModel, SaveModel, PollVoteModel } from "../../models/like.ts";
import { FollowModel } from "../../models/follow.ts";
import { BlockModel, isBlockedEitherWay } from "../../models/block.ts";
import { badRequest, forbidden, notFound } from "../../lib/errors.ts";
import { createPostSchema, editPostSchema, exploreSchema, feedSchema, objectIdSchema, voteSchema } from "./schemas.ts";
import { findByHandle } from "../users/profile.ts";
import { serializePost, serializePosts } from "./serialize.ts";
import { resolveMentions } from "./mentions.ts";
import { recordSignal } from "../feed/signals.ts";
import { MEANINGFUL_REPLY_BONUS, isMeaningful } from "../feed/score.ts";
import { screenAfterPublish } from "../../lib/safety.ts";
import { isOwnMediaUrl, resolveStreamMedia } from "../media/routes.ts";
import { forYouPage } from "../feed/routes.ts";
import type { InteractionType } from "../../models/interaction.ts";

export const postsRouter = Router();

function oid(value: unknown, label = "id") {
  const parsed = objectIdSchema.safeParse(value);
  if (!parsed.success) throw badRequest(`Invalid ${label}.`);
  return new Types.ObjectId(parsed.data);
}

/** Makes a user-supplied string safe to embed in a regex. */
function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Every user the viewer has blocked, or who has blocked them. */
async function hiddenAuthorIds(viewerId: string) {
  const rows = await BlockModel.find({
    $or: [{ blockerId: viewerId }, { blockedId: viewerId }],
  }).lean();
  return rows.map((b) => (String(b.blockerId) === viewerId ? b.blockedId : b.blockerId));
}

/** Loads a visible post or throws. Deleted and blocked both read as 404. */
async function loadPost(id: Types.ObjectId, viewerId?: string): Promise<PostDoc> {
  const post = await PostModel.findOne({ _id: id, deletedAt: null });
  if (!post) throw notFound("That post does not exist.");
  // Held and removed posts exist only for their author.
  if (post.status !== "live" && String(post.authorId) !== viewerId) throw notFound("That post does not exist.");
  // So are posts whose video is still processing (or failed).
  if (post.media.some((m) => m.status !== "ready") && String(post.authorId) !== viewerId) {
    throw notFound("That post does not exist.");
  }
  if (viewerId && (await isBlockedEitherWay(viewerId, String(post.authorId)))) {
    throw notFound("That post does not exist.");
  }
  return post;
}

/**
 * Tells each newly mentioned person, with the post's first line. An anonymous
 * post tells them without naming its author. `skip` is someone already told
 * another way (a reply's parent author gets the "reply" notice).
 */
function notifyMentions(post: PostDoc, ids: readonly Types.ObjectId[], skip: string | null = null) {
  const text = post.body.split("\n")[0]!.slice(0, 120);
  for (const id of ids) {
    if (String(id) === skip) continue;
    void notify({ userId: id, type: "mention", actorId: post.isAnonymous ? null : post.authorId, postId: post._id, text });
  }
}

/* ------------------------------------------------------------- create ---- */

postsRouter.post(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const input = createPostSchema.parse(req.body);
    const viewerId = req.userId!;
    const media = await resolveStreamMedia(input.media, viewerId);
    for (const m of media) {
      if (!m.url || !isOwnMediaUrl(m.url) || (m.posterUrl && !isOwnMediaUrl(m.posterUrl))) {
        throw badRequest("Media must be uploaded through the app.");
      }
    }

    let parentId: Types.ObjectId | null = null;
    let rootId: Types.ObjectId | null = null;
    let parentAuthorId: string | null = null;

    if (input.parentId) {
      const parent = await loadPost(new Types.ObjectId(input.parentId), viewerId);

      // Turned off by the author: nobody replies, the author included. That
      // covers the whole thread, so replies to replies are checked against
      // the post at the top too.
      if (parent.commentsOff) throw forbidden("Comments are turned off for this post.");
      if (parent.rootId && (await PostModel.exists({ _id: parent.rootId, commentsOff: true }))) {
        throw forbidden("Comments are turned off for this post.");
      }

      // Reply permissions are the parent author's choice, so they are checked
      // against the parent, not the reply.
      if (String(parent.authorId) !== viewerId) {
        if (parent.replyAudience === "following") {
          const follows = await FollowModel.exists({
            followerId: parent.authorId,
            followeeId: viewerId,
          });
          if (!follows) throw forbidden("Only people they follow can reply to this.");
        } else if (parent.replyAudience === "mentioned") {
          const mentioned = (parent.mentionIds ?? []).some((id) => String(id) === viewerId);
          if (!mentioned) throw forbidden("Only mentioned people can reply to this.");
        }
      }

      parentId = parent._id;
      parentAuthorId = String(parent.authorId);
      // A reply to a reply belongs to the same thread as its parent.
      rootId = parent.rootId ?? parent._id;
    }

    // Published at once and checked against the guidelines right after
    // (lib/safety.ts): a post that breaks them is taken down and its author told.
    const check = await screenAfterPublish([input.body, input.topic, ...(input.pollOptions ?? [])].filter(Boolean).join("\n"), {
      kind: parentId ? "reply" : "post",
      authorId: viewerId,
      youthAudience: true,
      // Stream videos are checked by their thumbnail once processed.
      imageUrls: media
        .filter((m) => !m.streamUid)
        .flatMap((m) => [...(m.kind === "photo" && m.url ? [m.url] : []), ...(m.posterUrl ? [m.posterUrl] : [])]),
    });

    const post = await PostModel.create({
      status: check.status,
      crisisFlag: check.crisis,
      authorId: viewerId,
      isAnonymous: input.isAnonymous,
      kind: input.kind,
      body: input.body,
      topic: input.topic ?? null,
      scripture: input.scripture ?? null,
      media,
      format: input.format ?? null,
      card: input.card ?? null,
      premiereAt: input.premiereAt ? new Date(input.premiereAt) : null,
      poll: input.pollOptions
        ? {
            options: input.pollOptions.map((text) => ({ text, votes: 0 })),
            endsAt: input.pollEndsAt ? new Date(input.pollEndsAt) : null,
          }
        : null,
      parentId,
      rootId,
      replyAudience: input.replyAudience,
      mentionIds: await resolveMentions(input.body, viewerId),
    });

    await check.afterSave("post", post._id);

    // Held posts stay unseen, so nobody is told about them.
    // A reply's parent author already gets the "reply" notice, not a second one.
    if (check.status === "live") notifyMentions(post, post.mentionIds, parentAuthorId);

    if (parentId && check.status === "live") {
      // Conversation health on the parent: thoughtful replies, and how many
      // different people are talking (see feed/score.ts conversation()).
      const meaningful = isMeaningful(input.body);
      const repliedBefore = await PostModel.exists({
        parentId,
        authorId: viewerId,
        _id: trusted({ $ne: post._id }),
        deletedAt: null,
      });
      await PostModel.updateOne(
        { _id: parentId },
        {
          $inc: {
            replyCount: 1,
            ...(meaningful ? { "stats.meaningfulReplies": 1 } : {}),
            ...(repliedBefore ? {} : { "stats.participants": 1 }),
          },
        },
      );
      void recordSignal({
        subject: `u:${viewerId}`,
        postId: parentId,
        type: "reply",
        bonus: meaningful ? MEANINGFUL_REPLY_BONUS : 0,
      });
      const parentDoc = await PostModel.findById(parentId).select("authorId").lean();
      if (parentDoc && String(parentDoc.authorId) !== viewerId) {
        void notify({
          userId: parentDoc.authorId,
          // An anonymous reply notifies without naming its author.
          type: "reply",
          actorId: input.isAnonymous ? null : viewerId,
          postId: parentId,
          text: input.body.split("\n")[0]!.slice(0, 120),
        });
      }
    }

    res.status(201).json({
      post: await serializePost(post, viewerId),
      // The app shows a gentle "this will appear once it's reviewed" note on
      // "held", and support resources when `crisis` is true.
      moderation: { status: check.status, crisis: check.crisis },
    });
  }),
);

/* --------------------------------------------------------------- feeds ---- */

/**
 * The home feed: the ranked "For you" feed (feed/build.ts). The chronological
 * following-only feed lives at GET /feed/following.
 */
postsRouter.get(
  "/feed",
  optionalAuth,
  handler(async (req, res) => {
    res.json(await forYouPage(req));
  }),
);

/** Everything public, newest first — what a signed-out visitor and Explore see. */
postsRouter.get(
  "/explore",
  optionalAuth,
  handler(async (req, res) => {
    const { cursor, limit, topic } = exploreSchema.parse(req.query);
    const hidden = req.userId ? await hiddenAuthorIds(req.userId) : [];

    const posts = await PostModel.find({
      parentId: null,
      deletedAt: null,
      status: "live",
      "media.status": trusted({ $nin: ["processing", "failed"] }),
      // Anchored and escaped: an unescaped user string here is a regex
      // injection, and `.*` would quietly turn the filter into a full scan.
      ...(topic
        ? { topic: trusted({ $regex: `^${escapeRegex(topic)}$`, $options: "i" }) }
        : {}),
      ...(hidden.length ? { authorId: trusted({ $nin: hidden }) } : {}),
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1);

    const page = posts.slice(0, limit);
    res.json({
      posts: await serializePosts(page, req.userId),
      nextCursor: posts.length > limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

/**
 * One author's public posts — the profile tab.
 *
 * Anonymous posts are excluded for EVERYONE, including the author. The profile
 * tab is the attribution surface: a post listed under a name is attributed to
 * that name, so an anonymous post cannot appear here without undoing the thing
 * the author asked for. They still see their own anonymous posts in the feed.
 */
postsRouter.get(
  "/author/:handle",
  optionalAuth,
  handler(async (req, res) => {
    const { cursor, limit } = feedSchema.parse(req.query);
    const author = await findByHandle(String(req.params.handle));
    const authorId = author.id as string;

    if (req.userId && (await isBlockedEitherWay(req.userId, authorId))) {
      throw notFound("That profile does not exist.");
    }

    const posts = await PostModel.find({
      authorId,
      parentId: null,
      isAnonymous: false,
      deletedAt: null,
      status: "live",
      "media.status": trusted({ $nin: ["processing", "failed"] }),
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1);

    const page = posts.slice(0, limit);
    res.json({
      posts: await serializePosts(page, req.userId),
      nextCursor: posts.length > limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

/* ---------------------------------------------------------- one thread ---- */

postsRouter.get(
  "/:id",
  optionalAuth,
  handler(async (req, res) => {
    const post = await loadPost(oid(req.params.id, "post id"), req.userId);
    res.json({ post: await serializePost(post, req.userId) });
  }),
);

/** A post's replies, oldest first — the order a conversation reads in. */
postsRouter.get(
  "/:id/replies",
  optionalAuth,
  handler(async (req, res) => {
    const { cursor, limit } = feedSchema.parse(req.query);
    const parent = await loadPost(oid(req.params.id, "post id"), req.userId);
    const hidden = req.userId ? await hiddenAuthorIds(req.userId) : [];

    const replies = await PostModel.find({
      parentId: parent._id,
      deletedAt: null,
      status: "live",
      "media.status": trusted({ $nin: ["processing", "failed"] }),
      ...(hidden.length ? { authorId: trusted({ $nin: hidden }) } : {}),
      ...(cursor ? { _id: trusted({ $gt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: 1 })
      .limit(limit + 1);

    const page = replies.slice(0, limit);
    res.json({
      posts: await serializePosts(page, req.userId),
      nextCursor: replies.length > limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

/* ----------------------------------------------------------------- edit ---- */

/**
 * PATCH /posts/:id { body?, commentsOff? } → { post }
 * The author only. New text is checked against the guidelines the same way a
 * new post is (and marks the post edited); media, poll and topic stay as they
 * were. `commentsOff` stops new replies; the ones already there stay.
 */
postsRouter.patch(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id, "post id");
    const input = editPostSchema.parse(req.body);
    const viewerId = req.userId!;
    const post = await PostModel.findOne({ _id: id, authorId: viewerId, deletedAt: null });
    if (!post) throw notFound("That post does not exist.");
    if (post.status === "removed") throw forbidden("This post was taken down, so it can't be edited.");

    if (input.commentsOff !== undefined) post.commentsOff = input.commentsOff;

    let check: Awaited<ReturnType<typeof screenAfterPublish>> | null = null;
    let newMentions: Types.ObjectId[] = [];
    if (input.body !== undefined && input.body !== post.body) {
      const before = new Set((post.mentionIds ?? []).map(String));
      const mentionIds = await resolveMentions(input.body, viewerId);
      newMentions = mentionIds.filter((id) => !before.has(String(id)));
      post.mentionIds = mentionIds;
      if (!input.body && !post.media.length && !post.poll) throw badRequest("Write something, or delete the post instead.");
      check = await screenAfterPublish([input.body, post.topic, ...(post.poll?.options.map((o) => o.text) ?? [])].filter(Boolean).join("\n"), {
        kind: post.parentId ? "reply" : "post",
        authorId: viewerId,
        youthAudience: true,
        imageUrls: [],
      });
      const wasLive = post.status === "live";
      // What the parent counted for this reply, before the text changes.
      const wasMeaningful = isMeaningful(post.body);
      post.body = input.body;
      post.editedAt = new Date();
      if (check.status === "held" && wasLive) {
        post.status = "held";
        // A reply only counts on its parent while it is live.
        if (post.parentId) {
          await PostModel.updateOne(
            { _id: post.parentId },
            { $inc: { replyCount: -1, ...(wasMeaningful ? { "stats.meaningfulReplies": -1 } : {}) } },
          );
        }
      } else if (wasLive && post.parentId) {
        // Still live: keep the parent's count of meaningful replies in step
        // with the new text (delete later reads the body it counted).
        const delta = Number(isMeaningful(input.body)) - Number(wasMeaningful);
        if (delta) await PostModel.updateOne({ _id: post.parentId }, { $inc: { "stats.meaningfulReplies": delta } });
      }
    }
    await post.save();
    if (check) await check.afterSave("post", post._id);
    // Only people added by this edit, and only while the post can be seen.
    if (newMentions.length && post.status === "live") {
      const parent = post.parentId ? await PostModel.findById(post.parentId).select("authorId").lean() : null;
      notifyMentions(post, newMentions, parent ? String(parent.authorId) : null);
    }

    res.json({ post: await serializePost(post, viewerId) });
  }),
);

/* --------------------------------------------------------------- delete ---- */

/**
 * The author deletes their own post or reply; the author of a post may also
 * remove replies to it (their comments section, their call).
 */
postsRouter.delete(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id, "post id");
    const viewerId = req.userId!;
    const target = await PostModel.findOne({ _id: id, deletedAt: null }).select("authorId parentId").lean();
    if (!target) throw notFound("That post does not exist.");
    let allowed = String(target.authorId) === viewerId;
    if (!allowed && target.parentId) {
      const parent = await PostModel.findOne({ _id: target.parentId }).select("authorId").lean();
      allowed = Boolean(parent) && String(parent!.authorId) === viewerId;
    }
    if (!allowed) throw notFound("That post does not exist.");
    // Soft delete. `deletedAt: null` in the write means two deletes racing
    // cannot both move the parent's counter.
    const post = await PostModel.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: { deletedAt: new Date() } },
    );
    if (!post) throw notFound("That post does not exist.");
    // Only a live reply was ever counted on its parent.
    if (post.parentId && post.status === "live") {
      await PostModel.updateOne(
        { _id: post.parentId },
        { $inc: { replyCount: -1, ...(isMeaningful(post.body) ? { "stats.meaningfulReplies": -1 } : {}) } },
      );
    }
    res.status(204).end();
  }),
);

/* ------------------------------------------------------- like and save ---- */

/**
 * Like and save are the same shape: a unique row plus a counter. The counter is
 * moved only when the write actually changed something, so a double tap or a
 * retry cannot inflate it.
 */
function reaction(
  path: string,
  Model: typeof LikeModel,
  signals: [InteractionType, InteractionType],
  counter?: "likeCount",
) {
  postsRouter.post(
    path,
    requireAuth,
    handler(async (req, res) => {
      const id = oid(req.params.id, "post id");
      const post = await loadPost(id, req.userId);

      const result = await Model.updateOne(
        { userId: req.userId, postId: id },
        { $setOnInsert: { userId: req.userId, postId: id } },
        { upsert: true },
      );
      if (result.upsertedCount > 0) {
        if (counter) await PostModel.updateOne({ _id: id }, { $inc: { [counter]: 1 } });
        void recordSignal({ subject: `u:${req.userId}`, postId: id, type: signals[0] });
        // Likes notify the author (grouped); saves are private and never do.
        if (signals[0] === "like") void notify({ userId: post.authorId, type: "like", actorId: req.userId, postId: id });
      }
      res.status(204).end();
    }),
  );

  postsRouter.delete(
    path,
    requireAuth,
    handler(async (req, res) => {
      const id = oid(req.params.id, "post id");
      const result = await Model.deleteOne({ userId: req.userId, postId: id });
      if (result.deletedCount > 0) {
        if (counter) await PostModel.updateOne({ _id: id }, { $inc: { [counter]: -1 } });
        void recordSignal({ subject: `u:${req.userId}`, postId: id, type: signals[1] });
      }
      res.status(204).end();
    }),
  );
}

reaction("/:id/like", LikeModel, ["like", "unlike"], "likeCount");
// Saves are private, so there is no public counter to move.
reaction("/:id/save", SaveModel, ["save", "unsave"]);

/** The saved screen. Private by definition, so always the signed-in user's. */
postsRouter.get(
  "/saved/mine",
  requireAuth,
  handler(async (req, res) => {
    // The cursor is a save's id: saves are listed newest saved first, and a
    // save id is unique and time-ordered where createdAt can tie.
    const { cursor, limit } = feedSchema.parse(req.query);
    const saves = await SaveModel.find({
      userId: req.userId,
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = saves.slice(0, limit);
    const posts = await PostModel.find({
      _id: trusted({ $in: page.map((s) => s.postId) }),
      deletedAt: null,
    });
    // Restore the save order; the $in query comes back in index order. A
    // saved post since deleted just drops out, so a page can be short.
    const byId = new Map(posts.map((p) => [String(p._id), p]));
    const ordered = page.map((s) => byId.get(String(s.postId))).filter(Boolean) as PostDoc[];
    res.json({
      posts: await serializePosts(ordered, req.userId),
      nextCursor: saves.length > limit ? String(page.at(-1)!._id) : null,
    });
  }),
);

/* ---------------------------------------------------------------- poll ---- */

postsRouter.post(
  "/:id/vote",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id, "post id");
    const { optionId } = voteSchema.parse(req.body);
    const post = await loadPost(id, req.userId);

    if (!post.poll) throw badRequest("That post is not a poll.");
    if (post.poll.endsAt && post.poll.endsAt < new Date()) throw badRequest("This poll has closed.");

    const option = post.poll.options.find((o) => String(o._id) === optionId);
    if (!option) throw badRequest("That option is not on this poll.");

    // The unique index on (userId, postId) is what enforces one vote each. If
    // the insert is rejected the counter is never touched, so a retry is safe.
    try {
      await PollVoteModel.create({ userId: req.userId, postId: id, optionId });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) throw badRequest("You already voted.");
      throw err;
    }

    await PostModel.updateOne(
      { _id: id, "poll.options._id": option._id },
      { $inc: { "poll.options.$.votes": 1 } },
    );
    void recordSignal({ subject: `u:${req.userId}`, postId: id, type: "vote" });

    res.json({ post: await serializePost(await loadPost(id, req.userId), req.userId) });
  }),
);
