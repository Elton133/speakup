import { Queue, Worker, type Job } from "bullmq";
import { redisConnection } from "./redis.ts";
import { logger } from "./logger.ts";

/**
 * Background jobs: push delivery, channel fan-out, video processing.
 *
 * With REDIS_URL set they go through BullMQ: durable across restarts, retried
 * with backoff, and shared by every server instance (any instance's worker
 * can pick a job up). Without it they run in-process on the next tick, which
 * is fine for one instance and for development — but a job in flight when the
 * process stops is lost.
 *
 * Handlers are registered at import time with `registerJob`; `startJobs()`
 * starts the worker once at boot.
 */
export type JobHandler<T = unknown> = (payload: T) => Promise<void>;

const handlers = new Map<string, JobHandler>();
const QUEUE = "forooms-jobs";
let queue: Queue | null = null;
let worker: Worker | null = null;

export function registerJob<T>(name: string, handler: JobHandler<T>): void {
  handlers.set(name, handler as JobHandler);
}

/** Queue work to run outside the request. Never throws to the caller. */
export async function enqueue<T>(name: string, payload: T): Promise<void> {
  if (!handlers.has(name)) return;
  if (queue) {
    try {
      await queue.add(name, payload, {
        attempts: 5,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      });
      return;
    } catch (err) {
      logger.error({ err, name }, "queue unavailable; running job in-process");
    }
  }
  const run = handlers.get(name)!;
  setImmediate(() => {
    run(payload).catch((err) => logger.error({ err, name }, "job failed"));
  });
}

/** Starts the BullMQ worker when Redis is configured. Call once at boot. */
export function startJobs() {
  const producer = redisConnection();
  const consumer = redisConnection();
  if (!producer || !consumer) return;
  queue = new Queue(QUEUE, { connection: producer });
  worker = new Worker(
    QUEUE,
    async (job: Job) => {
      const run = handlers.get(job.name);
      if (!run) throw new Error(`No handler for job ${job.name}`);
      await run(job.data);
    },
    { connection: consumer, concurrency: 10 },
  );
  worker.on("failed", (job, err) => logger.warn({ err, name: job?.name, attempts: job?.attemptsMade }, "job attempt failed"));
  logger.info("job queue on redis");
}

export async function stopJobs() {
  await worker?.close();
  await queue?.close();
}

export function jobHandlers() {
  return handlers;
}
