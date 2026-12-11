import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../lib/tokens.ts";
import { HttpError } from "../lib/errors.ts";
import { UserModel, ageGroupOf, type AgeGroup } from "../models/user.ts";

/**
 * Keeps the kids space and the open app apart, on the server — hiding screens
 * in the client is not protection.
 *
 *  - Kids (under 13) may reach only: their own account, auth, and /kids.
 *    No posts, comments, follows, forums, channels, search, uploads, events.
 *  - Everyone else is kept out of /kids (except the parent-consent links,
 *    which parents open without an account).
 *  - An account with no birth year yet (made through social sign-in) can read
 *    but cannot write anything social until it sets one: the age rules cannot
 *    apply to an age the server does not know.
 *
 * Runs before route-level auth, so it reads the bearer token itself and
 * treats an invalid one as anonymous (requireAuth rejects it afterwards).
 */

type Cached = { group: AgeGroup | "unknown"; until: number };
const cache = new Map<string, Cached>();

async function groupOf(userId: string): Promise<AgeGroup | "unknown"> {
  const hit = cache.get(userId);
  if (hit && hit.until > Date.now()) return hit.group;
  const user = await UserModel.findById(userId).select("birthYear").lean();
  const group = !user ? "unknown" : user.birthYear ? ageGroupOf(user) : "unknown";
  cache.set(userId, { group, until: Date.now() + 5 * 60_000 });
  if (cache.size > 100_000) cache.clear();
  return group;
}

/** Call after a birth year is set so the guard sees it immediately. */
export function forgetAgeCache(userId: string) {
  cache.delete(userId);
}

const KIDS_ALLOWED = [/^\/auth\//, /^\/users\/me$/, /^\/users\/me\/age$/, /^\/kids\//, /^\/health$/];
const NO_AGE_ALLOWED_WRITES = [/^\/auth\//, /^\/users\/me$/, /^\/users\/me\/age$/, /^\/feed\/events$/, /^\/notifications\//];
const PARENT_LINKS = /^\/kids\/consent\//;

export async function kidsGuard(req: Request, _res: Response, next: NextFunction) {
  try {
    const path = req.path;
    const header = req.get("authorization");
    let userId: string | null = null;
    if (header?.startsWith("Bearer ")) {
      try {
        userId = verifyAccessToken(header.slice(7).trim()).sub;
      } catch {
        userId = null;
      }
    }

    if (!userId) {
      // Signed out: /kids is only the parent links.
      if (path.startsWith("/kids/") && !PARENT_LINKS.test(path)) {
        return next(new HttpError(401, "Sign in to continue.", "unauthorized"));
      }
      return next();
    }

    const group = await groupOf(userId);
    if (group === "kids") {
      if (KIDS_ALLOWED.some((r) => r.test(path))) return next();
      return next(new HttpError(403, "That isn't available in the kids space.", "kids_restricted"));
    }
    if (path.startsWith("/kids/") && !PARENT_LINKS.test(path)) {
      return next(new HttpError(403, "This space is for kids accounts.", "not_kids"));
    }
    if (group === "unknown" && req.method !== "GET" && !NO_AGE_ALLOWED_WRITES.some((r) => r.test(path))) {
      return next(new HttpError(403, "Add your birth year to continue.", "age_required"));
    }
    next();
  } catch (err) {
    next(err);
  }
}
