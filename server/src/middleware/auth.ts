import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { verifyAccessToken } from "../lib/tokens.ts";
import { SessionModel } from "../models/session.ts";
import { unauthorized } from "../lib/errors.ts";
import { markActive } from "../lib/activity.ts";
import { deviceSubjectOf } from "../modules/feed/subject.ts";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
      sessionId?: string;
    }
  }
}

function read(req: Request) {
  const header = req.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

/**
 * Is the session behind this access token still alive?
 *
 * The signature alone is not enough. An access token is self-contained and
 * valid until it expires, so without this check a revoked session keeps full
 * access for the remainder of the access TTL. That is the difference between
 * "reset my password" evicting someone now and evicting them in fifteen
 * minutes — and the whole reason a person resets a password is that someone
 * else is in the account right now.
 *
 * The cost is one `_id` lookup against a collection Mongo keeps hot, on
 * requests that were already going to hit the database. Making sessions
 * genuinely revocable is worth that; the alternative is to cut the access TTL
 * far enough that the window stops mattering, which costs a refresh round-trip
 * many times more often.
 */
async function sessionIsLive(sessionId: string) {
  if (!Types.ObjectId.isValid(sessionId)) return false;
  const session = await SessionModel.findById(sessionId)
    .select("revokedAt expiresAt")
    .lean();
  if (!session) return false;
  if (session.revokedAt) return false;
  return session.expiresAt > new Date();
}

/** Rejects the request when there is no valid access token. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = read(req);
  if (!token) return next(unauthorized());
  const claims = verifyAccessToken(token);
  if (!(await sessionIsLive(claims.sid))) return next(unauthorized("Please sign in again."));
  req.userId = claims.sub;
  req.sessionId = claims.sid;
  markActive(`u:${claims.sub}`);
  next();
}

/** Attaches the viewer when present. For endpoints that differ for signed-in users. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = read(req);
  if (token) {
    try {
      const claims = verifyAccessToken(token);
      // Checked here too: otherwise a revoked session still gets viewer-scoped
      // data back — whether a post is liked, saved, who is blocked.
      if (await sessionIsLive(claims.sid)) {
        req.userId = claims.sub;
        req.sessionId = claims.sid;
      }
    } catch {
      // An expired token on an optional route is just an anonymous viewer.
    }
  }
  // Counted once a day: a signed-in person, or else the signed-out device.
  const subject = req.userId ? `u:${req.userId}` : deviceSubjectOf(req);
  if (subject) markActive(subject);
  next();
}
