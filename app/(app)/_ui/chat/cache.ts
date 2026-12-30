"use client";

import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";
import { api } from "../../../lib/forooms-api";
import type { MessageReaction } from "../../../lib/types";

/**
 * Small helpers for the chat caches. Every chat (DMs, circles, foroom rooms)
 * is an infinite query of pages that each carry `messages`, newest first.
 */
type Paged<M> = InfiniteData<{ messages: M[] } & Record<string, unknown>>;

/** Rewrites every message in a chat's cache. */
export function mapMessages<M extends { id: string }>(client: QueryClient, key: QueryKey, fn: (m: M) => M) {
  client.setQueryData<Paged<M>>(key, (d) => (d ? { ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.map(fn) })) } : d));
}

/** Puts a message at the bottom of the chat (the top of the first page), replacing any copy of it. */
export function prependMessage<M extends { id: string }>(client: QueryClient, key: QueryKey, message: M) {
  client.setQueryData<Paged<M>>(key, (d) =>
    d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [message, ...p.messages.filter((m) => m.id !== message.id)] } : p)) } : d,
  );
}

/** Takes a message out of the chat. */
export function dropMessage(client: QueryClient, key: QueryKey, id: string) {
  client.setQueryData<Paged<{ id: string }>>(key, (d) => (d ? { ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.filter((m) => m.id !== id) })) } : d));
}

/** Your tapback on a message as the server will count it: one per person, null takes it off. */
export function withMyReaction(reactions: MessageReaction[] | undefined, emoji: string | null): MessageReaction[] {
  const out = (reactions ?? [])
    .map((r) => (r.mine ? { ...r, count: r.count - 1, mine: false } : r))
    .filter((r) => r.count > 0);
  if (!emoji) return out;
  const hit = out.find((r) => r.emoji === emoji);
  return hit ? out.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r)) : [...out, { emoji, count: 1, mine: true }];
}

/**
 * Sends a tapback: shown at once, then the server's count. The live event
 * for it carries only the message id, so other people's screens refetch.
 */
export async function sendReaction(client: QueryClient, key: QueryKey, path: string, messageId: string, emoji: string | null) {
  mapMessages<{ id: string; reactions?: MessageReaction[] }>(client, key, (m) => (m.id === messageId ? { ...m, reactions: withMyReaction(m.reactions, emoji) } : m));
  try {
    const r = await api<{ reactions: MessageReaction[] }>(path, { method: "POST", json: { emoji } });
    mapMessages<{ id: string; reactions?: MessageReaction[] }>(client, key, (m) => (m.id === messageId ? { ...m, reactions: r.reactions } : m));
  } catch (e) {
    void client.invalidateQueries({ queryKey: key });
    throw e;
  }
}
