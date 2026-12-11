import { Redis } from "ioredis";
import { env } from "../config/env.ts";
import { logger } from "./logger.ts";

/**
 * Shared Redis connections, or null when REDIS_URL is empty (single instance,
 * everything in-process). Callers always branch on `redis()`; nothing assumes
 * it exists.
 */
let client: Redis | null = null;

export function redis() {
  if (!env.REDIS_URL) return null;
  if (!client) {
    client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
    client.on("error", (err) => logger.error({ err }, "redis error"));
  }
  return client;
}

/** A separate connection (BullMQ workers and pub/sub need their own). */
export function redisConnection() {
  if (!env.REDIS_URL) return null;
  const conn = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  conn.on("error", (err) => logger.error({ err }, "redis error"));
  return conn;
}

export async function closeRedis() {
  await client?.quit().catch(() => undefined);
  client = null;
}
