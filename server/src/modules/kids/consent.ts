import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env, isProd } from "../../config/env.ts";
import { HttpError } from "../../lib/errors.ts";
import { sendMail } from "../../lib/mailer.ts";
import { UserModel, type UserDoc } from "../../models/user.ts";

/**
 * Parental consent for under-13 accounts, behind one switch:
 *
 *  CONSENT_PROVIDER=email (default) — a PLACEHOLDER. The parent gets a
 *    one-time link and clicks Allow. Good for building and testing, but an
 *    email click is NOT verifiable consent under COPPA / GDPR-K / the UK
 *    Children's Code, so in production this mode keeps kids sign-up CLOSED
 *    (see assertKidsSignupOpen).
 *
 *  CONSENT_PROVIDER=provider — a verifiable consent service (k-ID, PRIVO,
 *    SuperAwesome…). The parent's email carries a link to the provider's
 *    flow (CONSENT_PROVIDER_URL + ?reference=…). The provider verifies the
 *    parent and calls back POST /kids/consent/webhook with
 *    { reference, decision: "approved" | "denied" }, signed in the header
 *    `X-Consent-Signature: <hex HMAC-SHA256 of the raw body>` with
 *    CONSENT_WEBHOOK_SECRET. Map the chosen vendor's own callback onto that
 *    shape in the vendor's dashboard or a thin adapter; nothing else in the
 *    app changes, because everything only reads `parentConsent.status`.
 */
const hash = (v: string) => createHash("sha256").update(v).digest("hex");

/** Throws when kids accounts must not be created yet. */
export function assertKidsSignupOpen() {
  if (isProd && env.CONSENT_PROVIDER === "email") {
    throw new HttpError(
      403,
      "Accounts for under-13s are opening soon. A parent or guardian will be able to set one up then.",
      "kids_closed",
    );
  }
}

export async function requestParentConsent(user: UserDoc) {
  if (!user.parentEmail) return;
  const token = randomBytes(24).toString("base64url");
  await UserModel.updateOne(
    { _id: user._id },
    { $set: { "parentConsent.status": "pending", "parentConsent.tokenHash": hash(token), "parentConsent.requestedAt": new Date() } },
  );

  const link =
    env.CONSENT_PROVIDER === "provider"
      ? `${env.CONSENT_PROVIDER_URL}${env.CONSENT_PROVIDER_URL.includes("?") ? "&" : "?"}reference=${encodeURIComponent(token)}`
      : `${env.WEB_URL.replace(/\/$/, "")}/parent-consent/${token}`;

  const lines = [
    `Hello,`,
    ``,
    `${user.displayName} has asked to join Forooms Kids, a space for children with short stories, quizzes and picture guides about noticing what screens and adverts teach.`,
    ``,
    `Kids accounts cannot post publicly, message anyone, follow strangers or comment. Nothing is shown to other people.`,
    ``,
    env.CONSENT_PROVIDER === "provider"
      ? `To confirm you are their parent or guardian and decide, open: ${link}`
      : `To allow or decline, open this link (it works once): ${link}`,
    ``,
    `If you don't know who this is, you can ignore this email and nothing will be turned on.`,
  ];
  const escape = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  await sendMail({
    to: user.parentEmail,
    subject: `${user.displayName} would like to use Forooms Kids`,
    text: lines.join("\n"),
    html: lines.map((l) => `<p>${escape(l)}</p>`).join(""),
  });
}

/** Records a decision for a reference/token. Returns the child's name, or null when unknown or used. */
export async function decideConsent(token: string, approve: boolean) {
  const user = await UserModel.findOneAndUpdate(
    { "parentConsent.tokenHash": hash(token), "parentConsent.status": "pending" },
    {
      $set: {
        "parentConsent.status": approve ? "approved" : "denied",
        "parentConsent.decidedAt": new Date(),
        // One use only.
        "parentConsent.tokenHash": null,
      },
    },
  ).lean();
  return user ? user.displayName : null;
}

/** Verifies a provider callback: hex HMAC-SHA256 of the raw body. */
export function verifyConsentWebhook(signature: string | undefined, rawBody: Buffer) {
  if (!signature || !env.CONSENT_WEBHOOK_SECRET) return false;
  const expected = Buffer.from(createHmac("sha256", env.CONSENT_WEBHOOK_SECRET).update(rawBody).digest("hex"));
  const given = Buffer.from(signature.trim());
  return expected.length === given.length && timingSafeEqual(expected, given);
}
