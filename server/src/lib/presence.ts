import { redis } from "./redis.ts";

/**
 * Who is in a room right now, and who is typing. In memory for one instance;
 * in Redis (sorted sets scored by time) when REDIS_URL is set, so every
 * instance sees the same counts.
 */
const PRESENCE_TTL = 3 * 60_000;
const TYPING_TTL = 5_000;

type Store = {
  touch(room: string, userId: string): Promise<void>;
  leave(room: string, userId: string): Promise<void>;
  count(room: string): Promise<number>;
  /** Who's here right now (user ids, most recent first, at most `limit`). */
  members(room: string, limit?: number): Promise<string[]>;
  setTyping(room: string, userId: string, name: string): Promise<void>;
  typing(room: string, except?: string): Promise<string[]>;
};

function memoryStore(): Store {
  const presence = new Map<string, Map<string, number>>();
  const typing = new Map<string, Map<string, { name: string; until: number }>>();
  return {
    async touch(room, userId) {
      let users = presence.get(room);
      if (!users) presence.set(room, (users = new Map()));
      users.set(userId, Date.now());
    },
    async leave(room, userId) {
      presence.get(room)?.delete(userId);
      typing.get(room)?.delete(userId);
    },
    async count(room) {
      const users = presence.get(room);
      if (!users) return 0;
      const cutoff = Date.now() - PRESENCE_TTL;
      for (const [id, at] of users) if (at < cutoff) users.delete(id);
      if (!users.size) presence.delete(room);
      return users.size;
    },
    async members(room, limit = 50) {
      const users = presence.get(room);
      if (!users) return [];
      const cutoff = Date.now() - PRESENCE_TTL;
      return [...users.entries()]
        .filter(([, at]) => at >= cutoff)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([id]) => id);
    },
    async setTyping(room, userId, name) {
      let users = typing.get(room);
      if (!users) typing.set(room, (users = new Map()));
      users.set(userId, { name, until: Date.now() + TYPING_TTL });
    },
    async typing(room, except) {
      const users = typing.get(room);
      if (!users) return [];
      const now = Date.now();
      const out: string[] = [];
      for (const [id, t] of users) {
        if (t.until < now) users.delete(id);
        else if (id !== except) out.push(t.name);
      }
      return out.slice(0, 3);
    },
  };
}

function redisStore(): Store {
  const r = redis()!;
  const pk = (room: string) => `pr:${room}`;
  const tk = (room: string) => `ty:${room}`;
  return {
    async touch(room, userId) {
      await r.multi().zadd(pk(room), Date.now(), userId).pexpire(pk(room), PRESENCE_TTL * 2).exec();
    },
    async leave(room, userId) {
      await r.zrem(pk(room), userId);
      // Typing members are "userId|name"; remove whatever name they had.
      const members = await r.zrange(tk(room), 0, -1);
      const mine = members.filter((m) => m.startsWith(`${userId}|`));
      if (mine.length) await r.zrem(tk(room), ...mine);
    },
    async count(room) {
      const cutoff = Date.now() - PRESENCE_TTL;
      await r.zremrangebyscore(pk(room), 0, cutoff);
      return r.zcard(pk(room));
    },
    async members(room, limit = 50) {
      const cutoff = Date.now() - PRESENCE_TTL;
      await r.zremrangebyscore(pk(room), 0, cutoff);
      return r.zrevrange(pk(room), 0, limit - 1);
    },
    async setTyping(room, userId, name) {
      const members = await r.zrange(tk(room), 0, -1);
      const old = members.filter((m) => m.startsWith(`${userId}|`));
      const tx = r.multi();
      if (old.length) tx.zrem(tk(room), ...old);
      tx.zadd(tk(room), Date.now() + TYPING_TTL, `${userId}|${name}`).pexpire(tk(room), TYPING_TTL * 4);
      await tx.exec();
    },
    async typing(room, except) {
      const now = Date.now();
      await r.zremrangebyscore(tk(room), 0, now);
      const members = await r.zrange(tk(room), 0, -1);
      return members
        .map((m) => m.split("|"))
        .filter(([id]) => id !== except)
        .map(([, ...name]) => name.join("|"))
        .slice(0, 3);
    },
  };
}

let store: Store | null = null;
export function presence(): Store {
  store ??= redis() ? redisStore() : memoryStore();
  return store;
}
