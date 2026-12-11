import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../../config/env.ts";
import { unauthorized } from "../../lib/errors.ts";

/**
 * Both providers issue an OpenID Connect ID token: a JWT signed with a key
 * published at a well-known JWKS endpoint. We verify the signature, issuer and
 * audience ourselves rather than calling a "tokeninfo" endpoint — no network
 * round trip on the hot path, and no trusting a third party's parsing.
 *
 * `createRemoteJWKSet` caches the keys and refetches on rotation.
 */
const googleJwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const appleJwks = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));

export type ProviderProfile = {
  provider: "google" | "apple";
  subject: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
};

export async function verifyGoogleIdToken(idToken: string): Promise<ProviderProfile> {
  if (!env.GOOGLE_CLIENT_IDS.length) throw unauthorized("Google sign-in is not configured.");
  try {
    const { payload } = await jwtVerify(idToken, googleJwks, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      // iOS, Android and web each have their own client id; any of ours is fine,
      // but a token minted for somebody else's app must be rejected.
      audience: env.GOOGLE_CLIENT_IDS,
    });
    return {
      provider: "google",
      subject: String(payload.sub),
      email: typeof payload.email === "string" ? payload.email.toLowerCase() : null,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === "string" ? payload.name : null,
    };
  } catch {
    throw unauthorized("Google sign-in could not be verified.");
  }
}

export async function verifyAppleIdToken(idToken: string): Promise<ProviderProfile> {
  if (!env.APPLE_CLIENT_IDS.length) throw unauthorized("Apple sign-in is not configured.");
  try {
    const { payload } = await jwtVerify(idToken, appleJwks, {
      issuer: "https://appleid.apple.com",
      audience: env.APPLE_CLIENT_IDS,
    });
    return {
      provider: "apple",
      subject: String(payload.sub),
      // Apple sends the email only on the FIRST authorization, and it may be a
      // private relay address. Treat it as a bonus, never as the identity key.
      email: typeof payload.email === "string" ? payload.email.toLowerCase() : null,
      emailVerified: payload.email_verified === true || payload.email_verified === "true",
      name: null, // Apple sends the name out-of-band, once, in the client payload.
    };
  } catch {
    throw unauthorized("Apple sign-in could not be verified.");
  }
}
