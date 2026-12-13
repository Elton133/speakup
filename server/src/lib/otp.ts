import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { trusted } from "mongoose";
import { env } from "../config/env.ts";
import { OtpModel } from "../models/otp.ts";
import { HttpError, badRequest } from "./errors.ts";

/**
 * One-time codes: 6 digits, good for 10 minutes and 5 tries. A number or
 * address can ask for a new one once a minute and 5 times an hour (an SMS
 * costs money, and codes on demand are how phones get spammed). Only hashes
 * are stored, keyed with the server secret so a database leak doesn't leak
 * usable codes.
 */
const CODE_TTL_MS = 10 * 60_000;
const TICKET_TTL_MS = 30 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 60_000;
const MAX_PER_HOUR = 5;

export type OtpChannel = "sms" | "email";

const hash = (value: string) => createHmac("sha256", env.JWT_ACCESS_SECRET).update(value).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const tooMany = (message: string, retryAfter: number) => new HttpError(429, message, "rate_limited", { retryAfter });

/** Makes a code for `target` and returns it (for the caller to send). */
export async function issueOtp(channel: OtpChannel, target: string, ip: string | null) {
  const now = Date.now();
  const recent = await OtpModel.find({ channel, target, createdAt: trusted({ $gte: new Date(now - 3600_000) }) })
    .sort({ createdAt: -1 })
    .select("createdAt")
    .lean();
  const last = recent[0]?.createdAt as Date | undefined;
  if (last && now - last.getTime() < RESEND_AFTER_MS) {
    const wait = Math.ceil((RESEND_AFTER_MS - (now - last.getTime())) / 1000);
    throw tooMany(`Wait ${wait} seconds before asking for another code.`, wait);
  }
  if (recent.length >= MAX_PER_HOUR) throw tooMany("Too many codes asked for. Try again in an hour.", 3600);

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await OtpModel.create({ channel, target, codeHash: hash(`${channel}:${target}:${code}`), expiresAt: new Date(now + CODE_TTL_MS), ip });
  return { code, expiresIn: CODE_TTL_MS / 1000, resendIn: RESEND_AFTER_MS / 1000 };
}

/**
 * Checks a code against the newest one sent to `target`. Wrong, expired and
 * used are told apart only as much as the person needs to act on.
 */
export async function verifyOtp(channel: OtpChannel, target: string, code: string) {
  const otp = await OtpModel.findOne({ channel, target, usedAt: null, verifiedAt: null }).sort({ createdAt: -1 });
  if (!otp || otp.expiresAt.getTime() < Date.now()) throw badRequest("That code has expired. Ask for a new one.");
  if (otp.attempts >= MAX_ATTEMPTS) throw badRequest("Too many wrong tries. Ask for a new code.");
  if (!same(otp.codeHash, hash(`${channel}:${target}:${code.trim()}`))) {
    otp.attempts += 1;
    await otp.save();
    const left = MAX_ATTEMPTS - otp.attempts;
    throw badRequest(left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong tries. Ask for a new code.");
  }
  otp.verifiedAt = new Date();
  await otp.save();
  return otp;
}

/** After a verified code with no account yet: a ticket to finish signing up. */
export async function ticketFor(otp: Awaited<ReturnType<typeof verifyOtp>>) {
  const ticket = randomBytes(24).toString("base64url");
  otp.ticketHash = hash(`ticket:${ticket}`);
  otp.ticketExpiresAt = new Date(Date.now() + TICKET_TTL_MS);
  await otp.save();
  return ticket;
}

/** Spends a sign-up ticket. Returns what it proved, or throws. */
export async function redeemTicket(ticket: string) {
  const otp = await OtpModel.findOneAndUpdate(
    { ticketHash: hash(`ticket:${ticket}`), usedAt: null, ticketExpiresAt: trusted({ $gt: new Date() }) },
    { $set: { usedAt: new Date() } },
  );
  if (!otp) throw badRequest("That took too long. Start again and we'll send a new code.");
  return { channel: otp.channel as OtpChannel, target: otp.target };
}

/** Undoes a spent ticket when account creation fails, so the person can fix the form and retry. */
export async function releaseTicket(ticket: string) {
  await OtpModel.updateOne({ ticketHash: hash(`ticket:${ticket}`) }, { $set: { usedAt: null } });
}
