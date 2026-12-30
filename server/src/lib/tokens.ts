import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.ts";
import { SessionModel } from "../models/session.ts";
import { unauthorized } from "./errors.ts";

export type AccessClaims = { sub: string; sid: string };

export function signAccessToken(userId: string, sessionId: string) {
  return jwt.sign({ sub: userId, sid: sessionId } satisfies AccessClaims, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
    issuer: "speakup",
  } as jwt.SignOptions);
}

export function verifyAccessToken(token: string): AccessClaims {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: "speakup" }) as AccessClaims;
  } catch {
    throw unauthorized("Your session has expired.");
  }
}

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/**
 * Refresh tokens are opaque random strings, not JWTs. There is nothing to read
 * in them, and validity is decided by the row — which is what makes revocation
 * work at all.
 */
export async function issueRefreshToken(userId: string, userAgent?: string) {
  const token = randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  const session = await SessionModel.create({
    userId,
    tokenHash: sha256(token),
    expiresAt,
    userAgent: userAgent ?? null,
  });
  return { token, sessionId: session.id as string, expiresAt };
}

/**
 * Rotates on every use. Re-presenting an already-rotated token means it leaked,
 * so every session for that user is revoked rather than just this one — the
 * attacker and the victim both get logged out, which is the safe outcome.
 */
/** How long a just-rotated refresh token may be presented again, as a retry. */
const REUSE_GRACE_MS = 2 * 60_000;

export async function rotateRefreshToken(token: string, userAgent?: string) {
  const current = await SessionModel.findOne({ tokenHash: sha256(token) });
  if (!current) throw unauthorized("Please sign in again.");

  // Reuse detection MUST come before the revoked check. A rotated token is
  // spent, so presenting it again means someone kept a copy — revoke every
  // session for the user so both the thief and the victim are logged out.
  //
  // This ordering is the whole feature: when rotation also set `revokedAt`,
  // the revoked guard below returned first and this branch never ran.
  //
  // Except just after a rotation: a phone that lost the answer to its refresh
  // (a timeout, a dropped signal, the app closed mid-request) retries with the
  // same token moments later. Within the grace window that is a retry, not
  // theft: it gets a fresh session of its own, and nobody is signed out.
  if (current.rotatedAt && Date.now() - current.rotatedAt.getTime() < REUSE_GRACE_MS && !current.revokedAt) {
    if (current.expiresAt.getTime() < Date.now()) throw unauthorized("Please sign in again.");
    const userId = String(current.userId);
    const next = await issueRefreshToken(userId, userAgent);
    return { userId, ...next };
  }
  if (current.rotatedAt) {
    await SessionModel.updateMany(
      { userId: current.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    throw unauthorized("Please sign in again.");
  }

  // Explicitly logged out, or expired.
  if (current.revokedAt) throw unauthorized("Please sign in again.");
  if (current.expiresAt.getTime() < Date.now()) throw unauthorized("Please sign in again.");

  // Spent, not revoked — the distinction is what makes reuse detectable.
  current.rotatedAt = new Date();
  await current.save();

  const userId = String(current.userId);
  const next = await issueRefreshToken(userId, userAgent);
  return { userId, ...next };
}

export async function revokeSession(token: string) {
  await SessionModel.updateOne({ tokenHash: sha256(token) }, { $set: { revokedAt: new Date() } });
}

export async function revokeAllSessions(userId: string) {
  await SessionModel.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
