import express from "express";
import helmet from "helmet";
import cors from "cors";
import { pinoHttp } from "pino-http";
import rateLimit from "./lib/rate-limit.ts";
import { env, isProd } from "./config/env.ts";
import { logger } from "./lib/logger.ts";
import { errorHandler, notFoundHandler } from "./middleware/error.ts";
import { authRouter } from "./modules/auth/routes.ts";
import { webAuthRouter } from "./modules/auth/web.ts";
import { usersRouter } from "./modules/users/routes.ts";
import { postsRouter } from "./modules/posts/routes.ts";
import { kidsGuard } from "./middleware/kids-guard.ts";
import { mediaRouter } from "./modules/media/routes.ts";
import { notificationsRouter } from "./modules/notifications/routes.ts";
import { engagementRouter } from "./modules/engagement/routes.ts";
import { forumsRouter } from "./modules/forums/routes.ts";
import { channelsRouter } from "./modules/channels/routes.ts";
import { creatorProfileRouter, creatorsRouter } from "./modules/creators/routes.ts";
import { dailyRouter } from "./modules/daily/routes.ts";
import { invitesRouter } from "./modules/invites/routes.ts";
import { kidsRouter } from "./modules/kids/routes.ts";
import { liveRouter } from "./modules/live/routes.ts";
import { stickersRouter } from "./modules/stickers/routes.ts";
import { reportsRouter } from "./modules/reports/routes.ts";
import { feedRouter } from "./modules/feed/routes.ts";
import { safetyRouter } from "./modules/safety/routes.ts";
import { outreachRouter } from "./modules/outreach/routes.ts";
import { searchRouter } from "./modules/search/routes.ts";
import { circlesRouter } from "./modules/circles/routes.ts";
import { roomsRouter } from "./modules/rooms/routes.ts";
import { metricsRouter } from "./modules/metrics/routes.ts";
import { teamInboxRouter, officialRouter } from "./modules/team/routes.ts";

export function createApp() {
  const app = express();

  // Behind a load balancer this is what makes req.ip (and therefore rate
  // limiting) reflect the real client rather than the proxy.
  app.set("trust proxy", isProd ? 1 : false);
  app.disable("x-powered-by");

  app.use(helmet());
  // Uptime pingers (the external cron that keeps the instance awake) hit
  // this every few minutes: answered before logging and rate limiting, so
  // they don't fill the logs. HEAD works too.
  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.use(
    cors({
      origin: env.CORS_ORIGINS.length ? env.CORS_ORIGINS : false,
      credentials: true,
    }),
  );
  app.use(
    express.json({
      limit: "100kb",
      // Webhooks (Cloudflare Stream, consent provider) are verified against the
      // exact bytes received, so keep them.
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(
    // Shares the process logger so redaction is defined once; see logger.ts
    // for why each redacted path is on the list.
    pinoHttp({ logger }),
  );
  app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: "draft-7", legacyHeaders: false }));

  // Before every route: kids reach only their own space, others stay out of
  // it, and accounts without an age cannot write socially. See kids-guard.ts.
  app.use(kidsGuard);
  app.use("/auth/web", webAuthRouter);
  app.use("/auth", authRouter);
  app.use("/users", usersRouter);
  app.use("/users", safetyRouter);
  app.use("/users", creatorProfileRouter);
  app.use("/feed", feedRouter);
  app.use("/posts", postsRouter);
  // Feedback ("see more/less") and reactions live under /posts/:id/… too.
  app.use("/posts", engagementRouter);
  app.use("/media", mediaRouter);
  app.use("/notifications", notificationsRouter);
  app.use("/forums", forumsRouter);
  app.use("/channels", channelsRouter);
  app.use("/creators", creatorsRouter);
  app.use("/daily", dailyRouter);
  // Invites: POST /forums/:id/invites lives in forums; resolve/accept here.
  app.use("/invites", invitesRouter);
  app.use("/kids", kidsRouter);
  app.use("/reports", reportsRouter);
  app.use("/outreach", outreachRouter);
  app.use("/search", searchRouter);
  app.use("/circles", circlesRouter);
  app.use("/rooms", roomsRouter);
  // Live audio rooms (LiveKit). Not the same as /rooms, which are one-on-one chats.
  app.use("/live", liveRouter);
  app.use("/stickers", stickersRouter);
  app.use("/metrics", metricsRouter);
  app.use("/team-inbox", teamInboxRouter);
  app.use("/official", officialRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
