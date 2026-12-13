import { env, isProd } from "../config/env.ts";
import { logger } from "./logger.ts";

/**
 * Sending a text message, behind one function. Providers:
 *
 *  - "moolre" (Ghana): POST https://api.moolre.com/open/sms/send with the
 *    X-API-VASKEY header. Needs MOOLRE_API_KEY and an approved sender ID
 *    (MOOLRE_SENDER_ID, at most 11 characters). Moolre answers HTTP 200 even
 *    for errors unless asked for strict codes, so success is read from the
 *    body: status 1 and code "SMS01".
 *  - "log": prints the message to the server log. Development only; in
 *    production it refuses, because a code in a log is a code anyone with log
 *    access can use.
 */
export function smsConfigured() {
  return env.SMS_PROVIDER === "moolre" ? Boolean(env.MOOLRE_API_KEY && env.MOOLRE_SENDER_ID) : !isProd;
}

export class SmsError extends Error {}

/** `to` is E.164 ("+233241234567"). Throws SmsError when it could not be sent. */
export async function sendSms(to: string, text: string): Promise<void> {
  if (env.SMS_PROVIDER !== "moolre") {
    if (isProd) throw new SmsError("Text messages aren't set up yet.");
    logger.info({ to }, `SMS (not sent: SMS_PROVIDER is not set)\n${text}`);
    return;
  }
  if (!env.MOOLRE_API_KEY || !env.MOOLRE_SENDER_ID) throw new SmsError("Text messages aren't set up yet.");

  // Moolre takes Ghana numbers without the plus: 233XXXXXXXXX.
  const recipient = to.replace(/^\+/, "");
  let body: { status?: number; code?: string; message?: string } = {};
  try {
    const res = await fetch("https://api.moolre.com/open/sms/send", {
      method: "POST",
      headers: { "content-type": "application/json", "X-API-VASKEY": env.MOOLRE_API_KEY, "X-Moolre-Http-Status": "strict" },
      body: JSON.stringify({
        type: 1,
        senderid: env.MOOLRE_SENDER_ID,
        messages: [{ recipient, message: text, ref: `otp-${Date.now()}` }],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    body = (await res.json().catch(() => ({}))) as typeof body;
  } catch (err) {
    logger.error({ err: (err as Error).message }, "SMS provider unreachable");
    throw new SmsError("We couldn't send a text right now. Try again in a minute.");
  }
  if (body.status === 1 && body.code === "SMS01") return;
  logger.error({ code: body.code, message: body.message }, "SMS not accepted by provider");
  throw new SmsError(body.code === "ASMS07" ? "Text messages aren't set up yet." : "We couldn't send a text right now. Try again in a minute.");
}
