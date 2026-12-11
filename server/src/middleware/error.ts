import type { NextFunction, Request, Response } from "express";
import { ZodError, z } from "zod";
import mongoose from "mongoose";
import { HttpError } from "../lib/errors.ts";
import { isProd } from "../config/env.ts";
import type { Logger } from "pino";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      log: Logger;
    }
  }
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: { code: "not_found", message: "Not found." } });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res
      .status(err.status)
      .json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: { code: "invalid_body", message: "Check the highlighted fields.", details: z.treeifyError(err) },
    });
  }
  // A unique-index violation is a conflict, not a server fault.
  if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? "value";
    return res
      .status(409)
      .json({ error: { code: "conflict", message: `That ${field} is already taken.` } });
  }

  req.log.error({ err }, "unhandled");
  // Never leak an internal message to a client.
  res.status(500).json({
    error: {
      code: "server_error",
      message: "Something went wrong on our end.",
      ...(isProd ? {} : { debug: err instanceof Error ? err.message : String(err) }),
    },
  });
}
