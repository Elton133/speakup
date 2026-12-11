import type { Request } from "express";

/**
 * Who is looking, for the purposes of personalisation.
 *
 * Signed in: `u:<userId>`. Signed out: `d:<deviceId>`, from the `X-Device-Id`
 * header the app and the website send (the website keeps it in a first-party
 * cookie and forwards it). A visitor with neither gets an unpersonalised feed.
 *
 * The device id is an opaque random token chosen by the client. It is not an
 * identity and grants nothing — it only decides whose taste profile a signal
 * lands in — so accepting it unauthenticated is safe. It is validated tightly
 * so it cannot be used to write arbitrary keys.
 */
const DEVICE_ID = /^[A-Za-z0-9_-]{16,64}$/;

export function subjectOf(req: Request): string | null {
  if (req.userId) return `u:${req.userId}`;
  const device = req.get("x-device-id");
  return device && DEVICE_ID.test(device) ? `d:${device}` : null;
}

export function deviceSubjectOf(req: Request): string | null {
  const device = req.get("x-device-id");
  return device && DEVICE_ID.test(device) ? `d:${device}` : null;
}

export function userIdOfSubject(subject: string) {
  return subject.startsWith("u:") ? subject.slice(2) : null;
}
