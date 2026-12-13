import { Router, type NextFunction, type Request, type Response } from "express";
import { env, isProd } from "../../config/env.ts";
import { HttpError } from "../../lib/errors.ts";
import { authRouter } from "./routes.ts";

/**
 * Sign-in for the website, using a secure cookie.
 *
 * The app keeps its refresh token in the device keychain. A browser has no
 * safe equivalent that page JavaScript can reach — localStorage is readable by
 * any script that ever runs on the page — so on the web the refresh token
 * lives in an httpOnly cookie the page cannot read at all, and only the
 * short-lived access token is handed to JavaScript (kept in memory).
 *
 *   POST /auth/web/register | login | google | apple | reset-password
 *        → same body as /auth/*, minus `refreshToken`; sets the cookie
 *   POST /auth/web/refresh   → { accessToken }   (reads and rotates the cookie)
 *   POST /auth/web/logout    → 204               (revokes and clears it)
 *
 * These delegate to the ordinary /auth handlers, so there is exactly one
 * implementation of passwords, tokens and rotation. This layer only moves the
 * refresh token between the JSON body and the cookie.
 *
 * Cross-site request forgery: every request must carry the custom header
 * `X-Forooms-Web: 1`. A browser will not let another site send a custom
 * header cross-origin without a CORS preflight, which the server only grants
 * to CORS_ORIGINS; and when an Origin header is present it must be one of
 * those too. The cookie is SameSite=Lax as a second line.
 */
export const webAuthRouter = Router();

const COOKIE = "forooms_session";
const PATH = "/auth/web";
const DELEGATED = new Set(["/register", "/login", "/google", "/apple", "/reset-password", "/refresh", "/logout", "/otp/send", "/otp/verify", "/otp/complete"]);

function readCookie(req: Request, name: string) {
  for (const part of (req.get("cookie") ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

// SameSite=None requires Secure; browsers drop it otherwise.
const SAME_SITE = env.SESSION_COOKIE_SAMESITE;
const SECURE = isProd || SAME_SITE === "none";

function setSession(res: Response, token: string) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: SECURE,
    sameSite: SAME_SITE,
    path: PATH,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 3600_000,
  });
}

function clearSession(res: Response) {
  res.clearCookie(COOKIE, { httpOnly: true, secure: SECURE, sameSite: SAME_SITE, path: PATH });
}

function csrf(req: Request, _res: Response, next: NextFunction) {
  if (req.get("x-forooms-web") !== "1") return next(new HttpError(403, "Missing web header.", "csrf"));
  const origin = req.get("origin");
  if (origin && !env.CORS_ORIGINS.includes(origin)) return next(new HttpError(403, "Origin not allowed.", "csrf"));
  next();
}

// One segment ("/login") or the code steps ("/otp/send", "/otp/verify", "/otp/complete").
webAuthRouter.post(["/:action", "/otp/:step"], csrf, (req, res, next) => {
  const action = req.params.step ? `/otp/${req.params.step}` : `/${req.params.action}`;
  if (!DELEGATED.has(action)) return next();

  // Refresh and logout take the token from the cookie, not the body.
  if (action === "/refresh" || action === "/logout") {
    const token = readCookie(req, COOKIE);
    if (action === "/logout") clearSession(res);
    if (!token) {
      return action === "/logout" ? res.status(204).end() : next(new HttpError(401, "Sign in to continue.", "unauthorized"));
    }
    req.body = { ...(req.body ?? {}), refreshToken: token };
  }

  // Move a refresh token in the response into the cookie, and out of the body.
  const json = res.json.bind(res);
  res.json = (body: unknown) => {
    if (body && typeof body === "object" && "refreshToken" in body) {
      const { refreshToken, ...rest } = body as { refreshToken: string } & Record<string, unknown>;
      setSession(res, refreshToken);
      return json(rest);
    }
    return json(body);
  };
  // A failed refresh (expired, reused, revoked) also ends the web session.
  if (action === "/refresh") {
    const status = res.status.bind(res);
    res.status = (code: number) => {
      if (code === 401) clearSession(res);
      return status(code);
    };
  }

  req.url = action;
  authRouter(req, res, next);
});
