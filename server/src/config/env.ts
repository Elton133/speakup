import { z } from "zod";

/**
 * Fail at boot, not at the first request. A missing JWT secret should stop the
 * process immediately — the alternative is a server that starts fine and signs
 * tokens with `undefined`.
 */
const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  MONGO_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, "use at least 32 chars: openssl rand -base64 48"),
  JWT_REFRESH_SECRET: z.string().min(32, "use at least 32 chars: openssl rand -base64 48"),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),
  CORS_ORIGINS: z
    .string()
    .default("")
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean)),

  // Every platform gets its own OAuth client id, and a token minted for one of
  // ours is valid for all of ours. Comma-separated; empty disables the provider
  // rather than failing at boot, so local dev works without credentials.
  GOOGLE_CLIENT_IDS: z
    .string()
    .default("")
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean)),
  // "on": sign-up and code log-in send a real 6-digit code by SMS or email.
  // "off" (for now, until Moolre and Resend are set up): sign-up skips the
  // code and goes straight to the profile, and people log in with a password.
  SIGNUP_CODES: z.enum(["on", "off"]).default("off"),
  // The iOS bundle id, plus the Services ID if Apple sign-in is offered on web.
  APPLE_CLIENT_IDS: z
    .string()
    .default("")
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean)),
  /**
   * Sign in with Apple key (developer portal → Keys, with "Sign in with
   * Apple" enabled). Used to keep each Apple sign-in's refresh token so that
   * deleting the account can revoke it, which the App Store requires. Unset,
   * Apple sign-in still verifies but the app keeps its Apple button hidden.
   * APPLE_PRIVATE_KEY is the .p8 file's PEM; "\n"-escaped on one line is fine.
   */
  APPLE_TEAM_ID: z.string().default(""),
  APPLE_KEY_ID: z.string().default(""),
  APPLE_PRIVATE_KEY: z.string().default(""),

  /* ------------------------------------------------------------- mail ---- */

  APP_NAME: z.string().default("Forooms"),
  /** Empty means no provider is configured; mail is logged instead of sent. */
  RESEND_API_KEY: z.string().default(""),
  MAIL_FROM: z.string().default("Forooms <onboarding@resend.dev>"),

  /**
   * Where a reset link points. The default is the app's own URL scheme, which
   * works today with no domain set up but only if the app is installed and the
   * mail client linkifies a custom scheme — many do not. Point this at a real
   * https page before launch and the flow needs no code change.
   */
  PASSWORD_RESET_URL_BASE: z.string().default("forooms://reset-password"),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().default(30),

  /** The public website, used for shareable links (invites, posts). */
  WEB_URL: z.string().default("http://localhost:3000"),

  /* ------------------------------------------------------- moderation ---- */

  /**
   * Claude screens posts, replies, messages and profiles before they go live.
   * Empty in development: everything is allowed and a warning is logged once.
   * In production an empty key means new content is HELD for review rather
   * than published unchecked — the app is open to teens.
   */
  ANTHROPIC_API_KEY: z.string().default(""),
  /**
   * The web session cookie's SameSite. "lax" (default) works when the site and
   * the API share a domain (forooms.co + api.forooms.co). "none" is needed
   * while the API lives on another domain (e.g. *.onrender.com); the
   * X-Forooms-Web header and Origin check still stop cross-site forgery.
   */
  SESSION_COOKIE_SAMESITE: z.enum(["lax", "none"]).default("lax"),

  /* ------------------------------------------------------------ media ---- */

  // Any S3-compatible store: AWS S3, Cloudflare R2 (set S3_ENDPOINT), MinIO.
  // Empty bucket disables uploads with a clear 503 instead of failing at boot.
  S3_BUCKET: z.string().default(""),
  S3_REGION: z.string().default("auto"),
  S3_ENDPOINT: z.string().default(""),
  S3_ACCESS_KEY_ID: z.string().default(""),
  S3_SECRET_ACCESS_KEY: z.string().default(""),
  /** Public base URL the stored objects are served from (CDN or bucket domain). */
  MEDIA_PUBLIC_URL: z.string().default(""),

  /* ------------------------------------------------------------ redis ---- */

  /**
   * Needed to run more than one server instance: shares background jobs
   * (BullMQ), live-connection fan-out, presence and rate limits. Empty runs
   * everything in-process, which is right for one instance and for dev.
   */
  REDIS_URL: z.string().default(""),

  /* ------------------------------------------------------------ video ---- */

  // Cloudflare Stream: transcoding, thumbnails and adaptive playback.
  CF_ACCOUNT_ID: z.string().default(""),
  /** API token with "Stream Write". */
  CF_STREAM_TOKEN: z.string().default(""),
  /** The `<CODE>` in customer-<CODE>.cloudflarestream.com. */
  CF_STREAM_CUSTOMER_CODE: z.string().default(""),
  /** Returned when the webhook is registered (PUT .../stream/webhook). */
  CF_STREAM_WEBHOOK_SECRET: z.string().default(""),

  /* --------------------------------------------------------- stickers ---- */

  /** GIPHY API key (developers.giphy.com) for GIF and sticker search. Unset, that search answers 503. */
  GIPHY_API_KEY: z.string().default(""),

  /* ------------------------------------------------------------- live ---- */

  // LiveKit: live audio rooms. LiveKit Cloud or a self-hosted server (the
  // same three values either way). Unset, live rooms answer 503.
  /** wss://<project>.livekit.cloud, or wss://live.example.com when self-hosted. */
  LIVEKIT_URL: z.string().default(""),
  LIVEKIT_API_KEY: z.string().default(""),
  LIVEKIT_API_SECRET: z.string().default(""),

  /* ---------------------------------------------------------- consent ---- */

  /**
   * How parental consent for under-13s is obtained. "email" is a placeholder
   * that is NOT verifiable consent; in production it keeps kids sign-up
   * closed. "provider" hands off to a verifiable consent service, which calls
   * back to POST /kids/consent/webhook signed with CONSENT_WEBHOOK_SECRET.
   */
  CONSENT_PROVIDER: z.enum(["email", "provider"]).default("email"),
  /** The provider's start URL; the server appends ?reference=<id>&email=<parent>. */
  CONSENT_PROVIDER_URL: z.string().default(""),
  CONSENT_WEBHOOK_SECRET: z.string().default(""),

  /* ------------------------------------------------------------- push ---- */

  /** Optional. Only needed with "enhanced push security" on in Expo. */
  EXPO_ACCESS_TOKEN: z.string().default(""),

  /**
   * Web push (browsers). A VAPID key pair: generate one with
   * `npx web-push generate-vapid-keys`. Empty turns web push off. The public
   * key is handed to the website by GET /notifications/web-push/key.
   */
  VAPID_PUBLIC_KEY: z.string().default(""),
  VAPID_PRIVATE_KEY: z.string().default(""),
  /**
   * Text messages (phone sign-in codes). "moolre" sends through Moolre
   * (Ghana) and needs MOOLRE_API_KEY (the SMS "VAS key") and an approved
   * MOOLRE_SENDER_ID (at most 11 characters). Unset: codes are printed in the
   * log in development and phone sign-in is off in production.
   */
  SMS_PROVIDER: z.enum(["", "moolre"]).default(""),
  MOOLRE_API_KEY: z.string().default(""),
  MOOLRE_SENDER_ID: z.string().max(11).default(""),
  /** A contact for push services: mailto: or https: address. */
  VAPID_SUBJECT: z.string().default("https://www.forooms.co"),
});

const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
