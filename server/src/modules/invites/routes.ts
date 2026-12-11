import { Router } from "express";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { HttpError, notFound } from "../../lib/errors.ts";
import { ForumInviteModel, ForumModel } from "../../models/forum.ts";
import { UserModel, publicUser } from "../../models/user.ts";
import { joinForum } from "../forums/routes.ts";
import { serializeForum } from "../forums/serialize.ts";

/**
 * Forum invites (created with POST /forums/:id/invites). Contract:
 * mobile/src/api/invites.ts.
 *
 *   GET  /invites/:code          → { forum, invitedBy }   404 unknown, 410 expired
 *   POST /invites/:code/accept   → { forumId }            joins; idempotent
 */
export const invitesRouter = Router();

const codeSchema = z.string().regex(/^[A-Za-z0-9_-]{6,16}$/);

async function load(code: unknown) {
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) throw notFound("That invite link doesn't work.");
  const invite = await ForumInviteModel.findOne({ code: parsed.data }).lean();
  if (!invite) throw notFound("That invite link doesn't work.");
  if (invite.expiresAt < new Date()) throw new HttpError(410, "That invite has expired. Ask for a new one.", "expired");
  const forum = await ForumModel.findOne({ _id: invite.forumId, deletedAt: null, status: "live" });
  if (!forum) throw notFound("That forum is no longer here.");
  return { invite, forum };
}

invitesRouter.get(
  "/:code",
  optionalAuth,
  handler(async (req, res) => {
    const { invite, forum } = await load(req.params.code);
    const inviter = await UserModel.findById(invite.invitedBy);
    res.json({
      forum: await serializeForum(forum, req.userId),
      invitedBy: inviter && !inviter.deletedAt ? publicUser(inviter) : null,
    });
  }),
);

invitesRouter.post(
  "/:code/accept",
  requireAuth,
  handler(async (req, res) => {
    const { invite, forum } = await load(req.params.code);
    await joinForum(forum, req.userId!);
    await ForumInviteModel.updateOne({ _id: invite._id }, { $inc: { uses: 1 } });
    res.json({ forumId: String(forum._id) });
  }),
);
