import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { SignJWT, decodeJwt, importPKCS8 } from "jose";
import { env } from "../config/env.ts";
import { logger } from "./logger.ts";

/**
 * Sign in with Apple, server side: turning the app's one-time authorization
 * code into a refresh token, and revoking that token when the account is
 * deleted (App Store guideline 5.1.1(v)).
 *
 * Both calls authenticate with a "client secret": a short-lived ES256 JWT
 * signed with the .p8 key from the Apple developer portal. Without
 * APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY nothing here runs: sign-in
 * still works (the ID token is verified on its own) and deletion still
 * succeeds, with a warning in the log.
 */

const APPLE = "https://appleid.apple.com";
const TIMEOUT_MS = 8000;

/** The .p8 key as PEM. Env vars often carry it on one line with literal "\n"s. */
function privateKeyPem() {
  return env.APPLE_PRIVATE_KEY.replace(/\\n/g, "\n").trim();
}

export function appleRevocationConfigured() {
  return Boolean(env.APPLE_CLIENT_IDS.length && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY);
}

let keyPromise: Promise<CryptoKey> | null = null;
const secrets = new Map<string, { jwt: string; until: number }>();

/** The client secret for `clientId`, cached for most of its hour. */
async function clientSecret(clientId: string) {
  const cached = secrets.get(clientId);
  if (cached && cached.until > Date.now()) return cached.jwt;
  keyPromise ??= importPKCS8(privateKeyPem(), "ES256").catch((err) => {
    keyPromise = null;
    throw err;
  });
  const key = await keyPromise;
  const jwt = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: env.APPLE_KEY_ID })
    .setIssuer(env.APPLE_TEAM_ID)
    .setIssuedAt()
    .setExpirationTime("1h")
    .setAudience(APPLE)
    .setSubject(clientId)
    .sign(key);
  secrets.set(clientId, { jwt, until: Date.now() + 50 * 60_000 });
  return jwt;
}

async function post(path: string, form: Record<string, string>) {
  return fetch(`${APPLE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/* ------------------------------------------------- stored, encrypted ---- */

// AES-256-GCM with a key derived from the refresh-token secret, so a database
// dump alone does not hand out working Apple tokens. Rotating that secret
// makes old blobs unreadable; revocation then logs and moves on.
function storageKey() {
  return Buffer.from(hkdfSync("sha256", env.JWT_REFRESH_SECRET, "forooms", "apple-refresh-token", 32));
}

type Stored = { clientId: string; token: string };

export function sealAppleToken(value: Stored): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", storageKey(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function openAppleToken(sealed: string): Stored | null {
  try {
    const [v, iv, tag, body] = sealed.split(".");
    if (v !== "v1" || !iv || !tag || !body) return null;
    const decipher = createDecipheriv("aes-256-gcm", storageKey(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    const text = Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(text) as Stored;
    return parsed.clientId && parsed.token ? parsed : null;
  } catch {
    return null;
  }
}

/* --------------------------------------------------------- exchange ---- */

let warned = false;

/**
 * Exchanges the authorization code from the app for a refresh token and
 * returns it sealed for storage, or null when it can't (not configured, code
 * expired or already used). The client id is the ID token's audience: the
 * code was minted for that same client. Never throws.
 */
export async function exchangeAppleCode(code: string, idToken: string): Promise<string | null> {
  if (!appleRevocationConfigured()) {
    if (!warned) {
      warned = true;
      logger.warn("Apple sign-in: APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY not set; tokens are not kept, so account deletion cannot revoke them");
    }
    return null;
  }
  try {
    const aud = decodeJwt(idToken).aud;
    const clientId = Array.isArray(aud) ? aud[0] : aud;
    if (!clientId || !env.APPLE_CLIENT_IDS.includes(clientId)) return null;
    const res = await post("/auth/token", {
      client_id: clientId,
      client_secret: await clientSecret(clientId),
      code,
      grant_type: "authorization_code",
    });
    if (!res.ok) {
      logger.warn({ status: res.status, body: (await res.text()).slice(0, 200) }, "Apple code exchange failed");
      return null;
    }
    const json = (await res.json()) as { refresh_token?: string };
    return json.refresh_token ? sealAppleToken({ clientId, token: json.refresh_token }) : null;
  } catch (err) {
    logger.warn({ err }, "Apple code exchange failed");
    return null;
  }
}

/**
 * Revokes a stored Apple refresh token (account deletion). Returns whether
 * Apple accepted it. Never throws: deleting an account must not fail on this.
 */
export async function revokeAppleToken(sealed: string | null | undefined): Promise<boolean> {
  if (!sealed) return false;
  if (!appleRevocationConfigured()) {
    logger.warn("Apple sign-in revocation skipped: Apple key not configured");
    return false;
  }
  const stored = openAppleToken(sealed);
  if (!stored) {
    logger.warn("Apple sign-in revocation skipped: stored token unreadable");
    return false;
  }
  try {
    const res = await post("/auth/revoke", {
      client_id: stored.clientId,
      client_secret: await clientSecret(stored.clientId),
      token: stored.token,
      token_type_hint: "refresh_token",
    });
    if (!res.ok) logger.warn({ status: res.status }, "Apple token revocation failed");
    return res.ok;
  } catch (err) {
    logger.warn({ err }, "Apple token revocation failed");
    return false;
  }
}
