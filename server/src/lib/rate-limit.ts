import expressRateLimit, { type Options } from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import { redis } from "./redis.ts";

/**
 * express-rate-limit, shared across instances when Redis is configured.
 * Without Redis each instance counts on its own, so N instances would allow
 * N times the limit — fine for one instance and development only.
 */
let n = 0;
export default function rateLimit(options: Partial<Options>) {
  const client = redis();
  const prefix = `rl:${n++}:`;
  return expressRateLimit({
    ...options,
    ...(client
      ? {
          store: new RedisStore({
            prefix,
            sendCommand: (command: string, ...args: string[]) => client.call(command, ...args) as Promise<RedisReply>,
          }),
        }
      : {}),
  });
}
