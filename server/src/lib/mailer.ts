import { env, isProd } from "../config/env.ts";
import { logger } from "./logger.ts";

/**
 * Sending mail, behind one function.
 *
 * With no provider configured the message is logged instead of sent, so the
 * whole reset flow is testable locally without credentials. Adding a different
 * provider means one more branch in {@link sendMail} — everything upstream
 * builds a `Mail` and does not care how it leaves.
 */
export type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export function mailerConfigured() {
  return env.RESEND_API_KEY.length > 0;
}

export async function sendMail(mail: Mail): Promise<void> {
  if (!mailerConfigured()) {
    // Deliberately loud, and only useful in development: the link is printed so
    // it can be followed. In production a missing provider is an error, not a
    // convenience — silently logging password reset links to stdout would put
    // account-takeover credentials into the log aggregator.
    if (isProd) {
      logger.error({ to: mail.to }, "No mail provider configured; message dropped");
      return;
    }
    logger.info(
      { to: mail.to, subject: mail.subject },
      `MAIL (not sent — no provider configured)\n${mail.text}`,
    );
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    }),
  });

  if (!res.ok) {
    // The body can carry the recipient, so it is not logged verbatim.
    throw new Error(`Mail provider rejected the message (${res.status})`);
  }
}

/* --------------------------------------------------------- templates ---- */

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function passwordResetMail(to: string, link: string, minutes: number): Mail {
  const app = env.APP_NAME;
  const safeLink = escapeHtml(link);
  return {
    to,
    subject: `Reset your ${app} password`,
    text: [
      `Someone asked to reset the password for your ${app} account.`,
      "",
      `Open this link to choose a new one — it expires in ${minutes} minutes:`,
      link,
      "",
      "If this was not you, you can ignore this email. Your password has not changed.",
    ].join("\n"),
    html: `<!doctype html>
<html><body style="margin:0;padding:24px;background:#F6F5F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:16px;padding:32px">
    <h1 style="margin:0 0 16px;font-size:22px;color:#17171D">Reset your password</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:22px;color:#55555F">
      Someone asked to reset the password for your ${escapeHtml(app)} account.
      This link expires in ${minutes} minutes.
    </p>
    <a href="${safeLink}"
       style="display:inline-block;padding:13px 22px;border-radius:999px;background:#17171D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:15px">
      Choose a new password
    </a>
    <p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#8A8A94">
      If this was not you, ignore this email — your password has not changed.
    </p>
  </div>
</body></html>`,
  };
}

/** A one-time code for logging in or signing up. */
export function otpMail(to: string, code: string): Mail {
  const app = env.APP_NAME;
  return {
    to,
    subject: `${code} is your ${app} code`,
    text: [`Your ${app} code is ${code}.`, "", "It expires in 10 minutes. If you didn't ask for it, you can ignore this email."].join("\n"),
    html: `<!doctype html>
<html><body style="margin:0;padding:24px;background:#000;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:440px;margin:0 auto;background:#121212;border-radius:16px;padding:32px;color:#fff">
    <p style="margin:0 0 8px;font-size:15px;color:#a5a5a0">Your ${escapeHtml(app)} code</p>
    <p style="margin:0 0 20px;font-size:40px;font-weight:700;letter-spacing:8px">${escapeHtml(code)}</p>
    <p style="margin:0;font-size:14px;line-height:21px;color:#a5a5a0">It expires in 10 minutes. If you didn't ask for it, you can ignore this email. Never share this code with anyone.</p>
  </div>
</body></html>`,
  };
}
