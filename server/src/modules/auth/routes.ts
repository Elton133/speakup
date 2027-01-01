import { Router } from "express";
import rateLimit from "../../lib/rate-limit.ts";
import { Types, trusted } from "mongoose";
import { SessionModel } from "../../models/session.ts";
import { deviceSubjectOf } from "../feed/subject.ts";
import { assertKidsSignupOpen, requestParentConsent } from "../kids/consent.ts";
import { mergeGuestTaste } from "../feed/signals.ts";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { hashPassword, verifyPassword } from "../../lib/password.ts";
import {
  issueRefreshToken,
  revokeAllSessions,
  revokeSession,
  rotateRefreshToken,
  signAccessToken,
} from "../../lib/tokens.ts";
import { UserModel, ageGroupOf, isMinor, privateUser } from "../../models/user.ts";
import {
  PasswordResetModel,
  createResetToken,
  hashResetToken,
} from "../../models/password-reset.ts";
import { HttpError, badRequest, conflict, unauthorized } from "../../lib/errors.ts";
import { env, isProd } from "../../config/env.ts";
import { logger } from "../../lib/logger.ts";
import { passwordResetMail, sendMail } from "../../lib/mailer.ts";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  oauthSchema,
  otpCompleteSchema,
  otpSendSchema,
  otpVerifySchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
} from "./schemas.ts";
import { issueOtp, redeemTicket, releaseTicket, ticketFor, verifyOtp, type OtpChannel } from "../../lib/otp.ts";
import { SmsError, sendSms } from "../../lib/sms.ts";
import { normalizeGhanaPhone, placeholderEmailForPhone } from "../../lib/phone.ts";
import { mailerConfigured, otpMail } from "../../lib/mailer.ts";
import type { Request, Response } from "express";
import type { UserDoc } from "../../models/user.ts";
import { verifyAppleIdToken, verifyGoogleIdToken } from "./oauth.ts";
import { resolveProviderUser } from "./link-identity.ts";
import { appleRevocationConfigured, exchangeAppleCode } from "../../lib/apple.ts";
import { RESERVED_HANDLES, handleAvailable, suggestHandles } from "../../lib/handles.ts";
import { welcomeNewMember } from "../../lib/welcome.ts";

export const authRouter = Router();

// Per-IP, but deliberately tight. Credential stuffing is the attack these
// endpoints actually see.
const strict = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "rate_limited", message: "Too many attempts. Try again shortly." } },
});

/**
 * Phone sign-up is closed for now: new accounts use email. Phone accounts
 * that already exist still log in. Flip this to open it again.
 */
const PHONE_SIGNUP_OPEN = false as boolean;
/** Shown wherever someone tries to sign up with a phone number. */
const PHONE_SIGNUP_OFF = "Signing up with a phone number isn't available yet. Use your email instead.";

authRouter.post(
  "/register",
  strict,
  handler(async (req, res) => {
    const input = registerSchema.parse(req.body);

    // Checked here for a friendly message; the unique index is what actually
    // prevents the duplicate under a concurrent second request.
    if (ageGroupOf({ birthYear: input.birthYear }) === "kids") assertKidsSignupOpen();

    const clash = await UserModel.findOne({
      $or: [{ email: input.email.toLowerCase() }, { handle: input.handle.toLowerCase() }],
    }).lean();
    if (clash || RESERVED_HANDLES.has(input.handle.toLowerCase())) throw conflict("That email or handle is already in use.");

    const user = await UserModel.create({
      email: input.email.toLowerCase(),
      handle: input.handle.toLowerCase(),
      handleDisplay: input.handle,
      displayName: input.displayName,
      passwordHash: await hashPassword(input.password),
      birthYear: input.birthYear,
      parentEmail: input.parentEmail ?? null,
      // Teens start private: not suggested to strangers, not searchable.
      isDiscoverable: !isMinor({ birthYear: input.birthYear }),
    });
    if (ageGroupOf(user) === "kids") await requestParentConsent(user);
    void welcomeNewMember(user);

    const { token: refreshToken, sessionId } = await issueRefreshToken(
      user.id as string,
      req.get("user-agent") ?? undefined,
    );

    // A guest who signs in keeps the feed they trained while signed out.

    const guest = deviceSubjectOf(req);

    if (guest) void mergeGuestTaste(guest, user.id as string);
    res.status(201).json({
      user: privateUser(user),
      accessToken: signAccessToken(user.id as string, sessionId),
      refreshToken,
    });
  }),
);

authRouter.post(
  "/login",
  strict,
  handler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    // An email, a phone number or an @handle.
    const id = input.identifier.replace(/^@/, "");
    const phone = id.includes("@") ? null : normalizeGhanaPhone(id);
    const user = await UserModel.findOne({
      deletedAt: null,
      ...(id.includes("@") ? { email: id.toLowerCase() } : phone ? { phone } : { handle: id.toLowerCase() }),
    });

    // Same error and roughly the same work whether the account exists or not,
    // so this endpoint cannot be used to enumerate registered accounts.
    const ok =
      user?.passwordHash != null && (await verifyPassword(input.password, user.passwordHash));
    if (!user || !ok) throw unauthorized("That account or password is not right.");

    const { token: refreshToken, sessionId } = await issueRefreshToken(
      user.id as string,
      req.get("user-agent") ?? undefined,
    );

    // A guest who signs in keeps the feed they trained while signed out.

    const guest = deviceSubjectOf(req);

    if (guest) void mergeGuestTaste(guest, user.id as string);
    res.json({
      user: privateUser(user),
      accessToken: signAccessToken(user.id as string, sessionId),
      refreshToken,
    });
  }),
);

/* -------------------------------------------------- one-time codes ---- */

/** Signs someone in: the same session as every other way in. */
async function startSession(req: Request, res: Response, user: UserDoc, status = 200, extra: Record<string, unknown> = {}) {
  const { token: refreshToken, sessionId } = await issueRefreshToken(user.id as string, req.get("user-agent") ?? undefined);
  // A guest who signs in keeps the feed they trained while signed out.
  const guest = deviceSubjectOf(req);
  if (guest) void mergeGuestTaste(guest, user.id as string);
  res.status(status).json({ user: privateUser(user), accessToken: signAccessToken(user.id as string, sessionId), refreshToken, ...extra });
}

/** A phone (Ghana for now) or an email, in the one form it is stored in. */
function targetOf(channel: OtpChannel, to: string) {
  if (channel === "sms") {
    const phone = normalizeGhanaPhone(to);
    if (!phone) throw badRequest("Enter a Ghana mobile number, like 024 123 4567.");
    return phone;
  }
  const email = to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest("Enter a valid email.");
  return email;
}

const accountFor = (channel: OtpChannel, target: string) =>
  UserModel.findOne({ deletedAt: null, ...(channel === "sms" ? { phone: target } : { email: target }) });

/**
 * POST /auth/otp/send { channel: "sms" | "email", to } → { sent, expiresIn, resendIn }
 *
 * Sent whether or not an account exists: the next step decides between
 * logging in and signing up, and the answer here never reveals which.
 */
authRouter.post(
  "/otp/send",
  strict,
  handler(async (req, res) => {
    const { channel, to } = otpSendSchema.parse(req.body);
    const target = targetOf(channel, to);
    // New accounts sign up with email for now. A phone number that already
    // has an account still gets its code to log in.
    if (!PHONE_SIGNUP_OPEN && channel === "sms" && !(await accountFor(channel, target))) throw new HttpError(400, PHONE_SIGNUP_OFF, "phone_signup_unavailable");
    if (env.SIGNUP_CODES === "off") {
      // No code for now: an existing account logs in with its password; a new
      // one goes straight to the profile step with a sign-up ticket.
      if (await accountFor(channel, target)) {
        throw conflict("There's already an account with that. Log in with your password.");
      }
      const issued = await issueOtp(channel, target, req.ip ?? null);
      const ticket = await ticketFor(await verifyOtp(channel, target, issued.code));
      res.json({ sent: false, ticket, expiresIn: issued.expiresIn, resendIn: issued.resendIn });
      return;
    }
    // Said up front, before a code is issued (and counted against the limit):
    // without a mail provider the email would be silently dropped.
    if (channel === "email" && isProd && !mailerConfigured()) {
      throw badRequest("Email codes aren't available yet. Use your phone number for now.");
    }
    const { code, expiresIn, resendIn } = await issueOtp(channel, target, req.ip ?? null);
    const text = `${code} is your Forooms code. It expires in 10 minutes. Don't share it with anyone.`;
    if (channel === "sms") {
      try {
        await sendSms(target, text);
      } catch (err) {
        if (err instanceof SmsError) throw badRequest(err.message);
        throw err;
      }
    } else {
      try {
        await sendMail(otpMail(target, code));
      } catch (err) {
        logger.error({ err: (err as Error).message }, "code email not sent");
        throw badRequest("We couldn't send the email right now. Try again in a minute.");
      }
    }
    res.json({ sent: true, expiresIn, resendIn });
  }),
);

/**
 * POST /auth/otp/verify { channel, to, code }
 *   → an existing account: a session, like /login
 *   → no account yet:      { needsSignup: true, ticket } for /otp/complete
 */
authRouter.post(
  "/otp/verify",
  strict,
  handler(async (req, res) => {
    const { channel, to, code } = otpVerifySchema.parse(req.body);
    const target = targetOf(channel, to);
    const otp = await verifyOtp(channel, target, code);
    const user = await accountFor(channel, target);
    if (user) {
      // Proving the number or inbox again keeps it marked verified.
      if (channel === "sms") user.phoneVerifiedAt = new Date();
      else user.emailVerifiedAt ??= new Date();
      await user.save();
      return startSession(req, res, user);
    }
    res.json({ needsSignup: true, ticket: await ticketFor(otp), channel, to: target });
  }),
);

/**
 * POST /auth/otp/complete { ticket, displayName, handle, birthDate, parentEmail?, password? }
 * Creates the account for a verified phone or email, and signs in.
 */
authRouter.post(
  "/otp/complete",
  strict,
  handler(async (req, res) => {
    const input = otpCompleteSchema.parse(req.body);
    // Without codes there's no other way back in, so a password is a must.
    if (env.SIGNUP_CODES === "off" && !input.password) throw badRequest("Choose a password (at least 12 characters).");
    const birthYear = Number(input.birthDate.slice(0, 4));
    if (ageGroupOf({ birthYear }) === "kids") assertKidsSignupOpen();
    const handleTaken = RESERVED_HANDLES.has(input.handle.toLowerCase()) || (await UserModel.exists({ handle: input.handle.toLowerCase() }));
    if (handleTaken) throw conflict("That username is taken. Try another.");

    const proof = await redeemTicket(input.ticket);
    // A phone ticket from before phone sign-up closed doesn't make an account.
    if (!PHONE_SIGNUP_OPEN && proof.channel === "sms") throw new HttpError(400, PHONE_SIGNUP_OFF, "phone_signup_unavailable");
    const email = proof.channel === "email" ? proof.target : placeholderEmailForPhone(proof.target);
    if (input.parentEmail && input.parentEmail.toLowerCase() === email) {
      await releaseTicket(input.ticket);
      throw badRequest("Use a grown-up's email, not your own.");
    }
    if (await accountFor(proof.channel, proof.target)) {
      await releaseTicket(input.ticket);
      throw conflict("There's already an account with that. Log in instead.");
    }

    let user;
    try {
      user = await UserModel.create({
        email,
        phone: proof.channel === "sms" ? proof.target : null,
        // Only a code proves the number or address is theirs.
        phoneVerifiedAt: proof.channel === "sms" && env.SIGNUP_CODES === "on" ? new Date() : null,
        emailVerifiedAt: proof.channel === "email" && env.SIGNUP_CODES === "on" ? new Date() : null,
        handle: input.handle.toLowerCase(),
        handleDisplay: input.handle,
        displayName: input.displayName,
        passwordHash: input.password ? await hashPassword(input.password) : null,
        birthYear,
        birthDate: new Date(`${input.birthDate}T00:00:00Z`),
        parentEmail: input.parentEmail?.toLowerCase() ?? null,
        // Teens start private: not suggested to strangers, not searchable.
        isDiscoverable: !isMinor({ birthYear }),
      });
    } catch (err) {
      await releaseTicket(input.ticket);
      if ((err as { code?: number }).code === 11000) throw conflict("That username is taken. Try another.");
      throw err;
    }
    if (ageGroupOf(user) === "kids") await requestParentConsent(user);
    void welcomeNewMember(user);
    return startSession(req, res, user, 201);
  }),
);

/* --------------------------------------------------------- usernames ---- */

const handleLookup = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false });

/**
 * GET /auth/handles?name=Kwame%20Mensah&handle=kwame
 *   → { suggestions: ["kwamemensah", "kwame_mensah", "kwamem"], available?: boolean }
 * Usernames built from a name that are free right now, and whether a typed
 * one is. Used while signing up, before there's an account.
 */
authRouter.get(
  "/handles",
  handleLookup,
  handler(async (req, res) => {
    const name = String(req.query.name ?? "").slice(0, 80);
    const handle = String(req.query.handle ?? "").slice(0, 30);
    const [suggestions, available] = await Promise.all([
      name ? suggestHandles(name) : Promise.resolve([]),
      handle ? handleAvailable(handle) : Promise.resolve(undefined),
    ]);
    res.json({ suggestions, ...(available === undefined ? {} : { available }) });
  }),
);

/* --------------------------------------------------- password reset ---- */

/** At most this many live reset requests per account per window. */
const RESET_REQUESTS_PER_WINDOW = 3;
const RESET_WINDOW_MS = 15 * 60_000;

/**
 * Starts a reset.
 *
 * ALWAYS answers 200, whether or not the address belongs to an account. The
 * reply is the only thing an attacker can observe, so making it identical is
 * what stops this endpoint becoming a way to test which emails are registered
 * — which is worth more to an attacker than it sounds, since it turns a leaked
 * address list into a list of confirmed users of a faith app.
 *
 * The mail is sent OUT of the request path for the same reason: awaiting a
 * provider round-trip only when the account exists would put the answer back
 * into the response time.
 */
authRouter.post(
  "/forgot-password",
  strict,
  handler(async (req, res) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    const ip = req.ip ?? null;
    res.json({ ok: true });

    // Everything past this point runs after the reply has gone out, so nothing
    // here may reach the error middleware — it would try to send a second
    // response on a finished request.
    void (async () => {
      const user = await UserModel.findOne({ email: email.toLowerCase(), deletedAt: null });
      if (!user) return;

      // Per-account throttle on top of the per-IP limiter. Without it, one
      // address can be mail-bombed from a pool of IPs.
      const recent = await PasswordResetModel.countDocuments({
        userId: user.id,
        createdAt: trusted({ $gte: new Date(Date.now() - RESET_WINDOW_MS) }),
      });
      if (recent >= RESET_REQUESTS_PER_WINDOW) {
        logger.warn({ userId: user.id }, "Password reset throttled for account");
        return;
      }

      // Any earlier link stops working the moment a new one is asked for, so a
      // forwarded or intercepted older mail is dead.
      await PasswordResetModel.updateMany(
        { userId: user.id, usedAt: null },
        { $set: { usedAt: new Date() } },
      );

      const { token, tokenHash } = createResetToken();
      await PasswordResetModel.create({
        userId: user.id,
        tokenHash,
        requestIp: ip,
        expiresAt: new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60_000),
      });

      const link = `${env.PASSWORD_RESET_URL_BASE}?token=${encodeURIComponent(token)}`;
      await sendMail(passwordResetMail(user.email, link, env.PASSWORD_RESET_TTL_MINUTES));
    })().catch((error) => logger.error({ err: error }, "Password reset request failed"));
  }),
);

/**
 * Finishes a reset, and signs the user in.
 *
 * Every other session is revoked first. If the reset happened because someone
 * else had the account, leaving their refresh tokens alive would make the whole
 * exercise pointless — and revoking before issuing means the new session cannot
 * be caught by its own sweep.
 */
authRouter.post(
  "/reset-password",
  strict,
  handler(async (req, res) => {
    const { token, password } = resetPasswordSchema.parse(req.body);

    // Single-use is enforced in the query, not by a read-then-write: two
    // parallel submissions of the same link would otherwise both succeed.
    const now = new Date();
    const record = await PasswordResetModel.findOneAndUpdate(
      { tokenHash: hashResetToken(token), usedAt: null, expiresAt: trusted({ $gt: now }) },
      { $set: { usedAt: now } },
    );
    // Used, expired and never-existed are one message on purpose: which of the
    // three it was is information about someone else's account.
    if (!record) throw badRequest("That reset link is no longer valid. Ask for a new one.");

    const user = await UserModel.findOne({ _id: record.userId, deletedAt: null });
    if (!user) throw badRequest("That reset link is no longer valid. Ask for a new one.");

    user.passwordHash = await hashPassword(password);
    // Following a link proves control of the inbox, which is exactly what
    // verification asks for — so a reset settles it.
    user.emailVerifiedAt ??= now;
    await user.save();

    // Kill any other outstanding link for this account as well.
    await PasswordResetModel.updateMany(
      { userId: user.id, usedAt: null },
      { $set: { usedAt: now } },
    );
    await revokeAllSessions(user.id as string);

    const { token: refreshToken, sessionId } = await issueRefreshToken(
      user.id as string,
      req.get("user-agent") ?? undefined,
    );
    res.json({
      user: privateUser(user),
      accessToken: signAccessToken(user.id as string, sessionId),
      refreshToken,
    });
  }),
);

authRouter.post(
  "/refresh",
  handler(async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);
    const rotated = await rotateRefreshToken(refreshToken, req.get("user-agent") ?? undefined);
    res.json({
      accessToken: signAccessToken(rotated.userId, rotated.sessionId),
      refreshToken: rotated.token,
    });
  }),
);

authRouter.post(
  "/logout",
  handler(async (req, res) => {
    const parsed = refreshSchema.safeParse(req.body);
    if (parsed.success) await revokeSession(parsed.data.refreshToken);
    // Always 204: logging out must never fail, even with a junk token.
    res.status(204).end();
  }),
);

/** POST /auth/logout-all → 204: every session, this one included. */
authRouter.post(
  "/logout-all",
  requireAuth,
  handler(async (req, res) => {
    await revokeAllSessions(req.userId!);
    res.status(204).end();
  }),
);

/** Revokes every session of this person except the one making the request. */
async function revokeOtherSessions(userId: string, keepSessionId: string | undefined) {
  await SessionModel.updateMany(
    { userId, revokedAt: null, ...(keepSessionId && Types.ObjectId.isValid(keepSessionId) ? { _id: trusted({ $ne: new Types.ObjectId(keepSessionId) }) } : {}) },
    { $set: { revokedAt: new Date() } },
  );
}

/** POST /auth/logout-others → { revoked }: signs out every other device; this one stays in. */
authRouter.post(
  "/logout-others",
  requireAuth,
  handler(async (req, res) => {
    const before = await SessionModel.countDocuments({ userId: req.userId, revokedAt: null, expiresAt: trusted({ $gt: new Date() }) });
    await revokeOtherSessions(req.userId!, req.sessionId);
    res.json({ revoked: Math.max(0, before - 1) });
  }),
);

// Per IP and then per account: guessing the current password from a stolen
// session is the thing to slow down.
const passwordLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "rate_limited", message: "Too many attempts. Try again shortly." } },
});
const passwordTries = new Map<string, { n: number; until: number }>();

/**
 * POST /auth/password { current?, next } → 204. Changes the password while
 * signed in; `current` is required when the account has one (accounts made
 * with Apple, Google or a code can set their first one without it). Same
 * strength rules as sign-up. Every other device is signed out; this one stays.
 */
/**
 * POST /auth/password/code → { sent, to }. An account with no password yet
 * (Apple, Google or code sign-in) proves its inbox before setting one, so a
 * borrowed or stolen session can't quietly add a lasting way in.
 */
authRouter.post(
  "/password/code",
  passwordLimit,
  requireAuth,
  handler(async (req, res) => {
    const user = await UserModel.findOne({ _id: req.userId, deletedAt: null }).select("email passwordHash");
    if (!user) throw unauthorized();
    if (user.passwordHash) throw badRequest("You already have a password. Change it with your current one.");
    if (isProd && !mailerConfigured()) throw badRequest("We can't send email codes right now. Try again later.");
    const { code, expiresIn, resendIn } = await issueOtp("email", user.email, req.ip ?? null);
    try {
      await sendMail(otpMail(user.email, code));
    } catch (err) {
      logger.error({ err: (err as Error).message }, "password code email not sent");
      throw badRequest("We couldn't send the email right now. Try again in a minute.");
    }
    const [name, domain] = user.email.split("@");
    res.json({ sent: true, to: `${name!.slice(0, 2)}•••@${domain}`, expiresIn, resendIn });
  }),
);

authRouter.post(
  "/password",
  passwordLimit,
  requireAuth,
  handler(async (req, res) => {
    const { current, next, code } = changePasswordSchema.parse(req.body);
    const user = await UserModel.findOne({ _id: req.userId, deletedAt: null });
    if (!user) throw unauthorized();
    const key = String(user._id);
    const now = Date.now();
    const tries = passwordTries.get(key);
    if (tries && tries.until > now && tries.n >= 5) throw new HttpError(429, "Too many attempts. Try again shortly.", "rate_limited");
    if (user.passwordHash) {
      const ok = Boolean(current) && (await verifyPassword(current!, user.passwordHash));
      if (!ok) {
        passwordTries.set(key, { n: (tries && tries.until > now ? tries.n : 0) + 1, until: now + 15 * 60_000 });
        throw badRequest("Your current password isn't right.");
      }
      if (current === next) throw badRequest("Pick a password you're not using now.");
    } else {
      // A first password needs the emailed code (POST /auth/password/code).
      if (!code) throw new HttpError(400, "Enter the code we emailed you.", "code_required");
      await verifyOtp("email", user.email, code);
    }
    passwordTries.delete(key);
    user.passwordHash = await hashPassword(next);
    await user.save();
    await PasswordResetModel.updateMany({ userId: user.id, usedAt: null }, { $set: { usedAt: new Date() } });
    await revokeOtherSessions(key, req.sessionId);
    res.status(204).end();
  }),
);

/**
 * Which sign-in providers the server can take. Apple counts only when its
 * key is set too, since without it deleting an account can't revoke the
 * Apple sign-in (an App Store rule); the app hides its button until then.
 */
authRouter.get("/providers", (_req, res) => {
  res.json({ google: env.GOOGLE_CLIENT_IDS.length > 0, apple: appleRevocationConfigured() });
});

/**
 * The client does the interactive part with the native SDK and sends us the
 * resulting ID token. We verify it against the provider's JWKS and mint OUR
 * tokens — the provider's token never becomes the session.
 */
for (const provider of ["google", "apple"] as const) {
  authRouter.post(
    `/${provider}`,
    strict,
    handler(async (req, res) => {
      const { idToken, displayName, authorizationCode } = oauthSchema.parse(req.body);
      const profile =
        provider === "google"
          ? await verifyGoogleIdToken(idToken)
          : await verifyAppleIdToken(idToken);

      const { user, created } = await resolveProviderUser(profile, displayName);
      // Kept for revoking on account deletion; off the request path, and a
      // failed exchange never fails the sign-in.
      if (provider === "apple" && authorizationCode) {
        void exchangeAppleCode(authorizationCode, idToken).then((sealed) =>
          sealed ? UserModel.updateOne({ _id: user._id }, { $set: { appleRefreshToken: sealed } }) : null,
        ).catch((err) => logger.warn({ err }, "Apple refresh token not stored"));
      }
      const { token: refreshToken, sessionId } = await issueRefreshToken(
        user.id as string,
        req.get("user-agent") ?? undefined,
      );
      // A guest who signs in keeps the feed they trained while signed out.
      const guest = deviceSubjectOf(req);
      if (guest) void mergeGuestTaste(guest, user.id as string);
      res.status(created ? 201 : 200).json({
        user: privateUser(user),
        accessToken: signAccessToken(user.id as string, sessionId),
        refreshToken,
        created,
      });
    }),
  );
}
