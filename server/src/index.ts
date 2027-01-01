import { createApp } from "./app.ts";
import { env } from "./config/env.ts";
import { connectMongo, disconnectMongo } from "./db/mongo.ts";
import { initRealtime } from "./lib/realtime.ts";
import { rebaseHeat } from "./modules/feed/build.ts";
import { seedKidsContent } from "./modules/kids/routes.ts";
import { startJobs, stopJobs } from "./lib/jobs.ts";
import { closeRedis } from "./lib/redis.ts";
import { startSchedule } from "./lib/schedule.ts";

const conn = await connectMongo();
console.log(`mongo connected: ${conn.name}`);

await seedKidsContent();
startJobs();

const server = createApp().listen(env.PORT, () => {
  console.log(`speakup api on :${env.PORT} (${env.NODE_ENV})`);
});
// Socket.IO shares the HTTP server.
await initRealtime(server);

// Trending momentum decays continuously; re-base the stored values so the
// index on stats.heat stays a fair ordering. Every 5 minutes is plenty.
const heatTimer = setInterval(() => {
  rebaseHeat().catch((err) => console.error("heat rebase failed", err));
}, 5 * 60_000);
heatTimer.unref();

// Once-a-day work, like the "Today's question" nudge at 09:00 local time.
startSchedule();

// Finish in-flight requests before dying, or a deploy drops them.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(async () => {
      await stopJobs();
      await closeRedis();
      await disconnectMongo();
      process.exit(0);
    });
  });
}
