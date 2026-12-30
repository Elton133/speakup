import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { Types } from "mongoose";
import { env } from "../config/env.ts";
import { verifyAccessToken } from "./tokens.ts";
import { SessionModel } from "../models/session.ts";
import { UserModel } from "../models/user.ts";
import { logger } from "./logger.ts";
import { createAdapter } from "@socket.io/redis-adapter";
import { redisConnection } from "./redis.ts";
import { presence } from "./presence.ts";

/**
 * The live layer (Socket.IO on the same HTTP server, path `/realtime`).
 *
 * Clients connect with `auth: { token: <access token> }` and are put in their
 * own `user:<id>` room for notifications. They join and leave content rooms
 * as they open screens:
 *
 *   forum:<forumId>                  forum-wide activity, presence
 *   channel:<forumId>:<channelId>    chat messages, typing, presence
 *   broadcast:<channelId>            new updates on a followed channel
 *
 * Client → server:  "join" {room}, "leave" {room}, "typing" {room}
 * Server → client:  "message", "update", "notification", "typing" {room, names},
 *                   "presence" {room, count}, plus anything modules emit.
 *
 * Several instances: with REDIS_URL set, the Socket.IO Redis adapter fans
 * events out across instances and presence/typing live in Redis (presence.ts),
 * so a message sent on one instance reaches sockets connected to another.
 */

let io: Server | null = null;

const ROOM = /^(forum:[a-f0-9]{24}|channel:[a-f0-9]{24}:[a-f0-9]{24}|broadcast:[a-f0-9]{24}|circle:[a-f0-9]{24}|dm:[a-f0-9]{24})$/;

type Data = { userId: string; name: string; rooms: Set<string> };

/**
 * Who may join which room is checked by the module that owns it, so a private
 * forum can refuse. Modules register a check; rooms with none are open to any
 * signed-in user.
 */
type RoomCheck = (userId: string, room: string) => Promise<boolean>;
const roomChecks: { prefix: string; check: RoomCheck }[] = [];
export function registerRoomCheck(prefix: string, check: RoomCheck) {
  roomChecks.push({ prefix, check });
}

async function mayJoin(userId: string, room: string) {
  const rule = roomChecks.find((r) => room.startsWith(r.prefix));
  return rule ? rule.check(userId, room) : true;
}

export async function initRealtime(server: HttpServer): Promise<void> {
  const pub = redisConnection();
  const sub = redisConnection();
  io = new Server(server, {
    ...(pub && sub ? { adapter: createAdapter(pub, sub) } : {}),
    path: "/realtime",
    cors: { origin: env.CORS_ORIGINS.length ? env.CORS_ORIGINS : false, credentials: true },
    // A phone that drops off the network is noticed within ~45s.
    pingInterval: 20_000,
    pingTimeout: 25_000,
  });

  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth as { token?: string } | undefined)?.token;
      if (!token) return next(new Error("unauthorized"));
      const claims = verifyAccessToken(token);
      if (!Types.ObjectId.isValid(claims.sid)) return next(new Error("unauthorized"));
      const session = await SessionModel.findById(claims.sid).select("revokedAt expiresAt").lean();
      if (!session || session.revokedAt || session.expiresAt < new Date()) return next(new Error("unauthorized"));
      const user = await UserModel.findById(claims.sub).select("displayName deletedAt standing").lean();
      if (!user || user.deletedAt || user.standing?.state === "suspended") return next(new Error("unauthorized"));
      (socket.data as Data) = { userId: claims.sub, name: user.displayName, rooms: new Set() };
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const data = socket.data as Data;
    void socket.join(`user:${data.userId}`);

    socket.on("join", async (payload: { room?: unknown }, ack?: (ok: boolean) => void) => {
      const room = typeof payload?.room === "string" ? payload.room : "";
      if (!ROOM.test(room) || data.rooms.size >= 20 || !(await mayJoin(data.userId, room))) return ack?.(false);
      await socket.join(room);
      data.rooms.add(room);
      await presence().touch(room, data.userId);
      io?.to(room).emit("presence", { room, count: await presence().count(room) });
      ack?.(true);
    });

    socket.on("leave", (payload: { room?: unknown }) => {
      const room = typeof payload?.room === "string" ? payload.room : "";
      if (!data.rooms.has(room)) return;
      void socket.leave(room);
      data.rooms.delete(room);
    });

    socket.on("typing", async (payload: { room?: unknown }) => {
      const room = typeof payload?.room === "string" ? payload.room : "";
      // Foroom rooms, circles and DMs: rooms the socket already passed the join check for.
      if (!data.rooms.has(room) || !/^(channel|circle|dm):/.test(room)) return;
      await presence().setTyping(room, data.userId, data.name);
      await presence().touch(room, data.userId);
      socket.to(room).emit("typing", { room, names: await presence().typing(room) });
    });

    // Staying in a room keeps you "here".
    const heartbeat = setInterval(() => {
      for (const room of data.rooms) void presence().touch(room, data.userId);
    }, 60_000);

    socket.on("disconnect", async () => {
      clearInterval(heartbeat);
      for (const room of data.rooms) {
        await presence().leave(room, data.userId);
        io?.to(room).emit("presence", { room, count: await presence().count(room) });
      }
    });
  });

  logger.info("realtime gateway on /realtime");
}

/** Send an event to everyone in a room. A no-op until the gateway is running. */
export function emitTo(room: string, event: string, payload: unknown): void {
  io?.to(room).emit(event, payload);
}

/** Marks someone as active in a room from an HTTP request (reading or posting). */
export function markActive(room: string, userId: string) {
  void presence().touch(room, userId).catch(() => undefined);
}

/** How many people are present in a room right now (forum / channel). */
export async function presenceCount(room: string): Promise<number> {
  return presence().count(room);
}

/** Display names currently typing in a room (max 3), optionally excluding the viewer. */
export async function typingIn(room: string, except?: string): Promise<string[]> {
  return presence().typing(room, except);
}
