import type { ApiAuthor } from "@/api/types";
import type { Forum } from "@/api/forums";
import { forumRoute } from "./bypass-forums";

type Reply = { status: number; data?: unknown };

type StoredInvite = { code: string; forumId: string; invitedBy: ApiAuthor; expiresAt: number };

const WEB_BASE = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";
const WEEK = 7 * 24 * 60 * 60_000;
const invites = new Map<string, StoredInvite>();

const error = (status: number, code: string, message: string): Reply => ({
  status,
  data: { error: { code, message } },
});

function newCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let code = "";
  for (let i = 0; i < 8; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return invites.has(code) ? newCode() : code;
}

/**
 * Sample data for the invites endpoints (dev bypass only).
 *
 * Forum data lives privately in bypass-forums, so it is read and changed
 * through `forumRoute` the same way the app would over HTTP.
 *
 * Two fixed codes make the landing screen easy to try: `welcome` resolves to
 * the first sample forum, `expired` to the expired state.
 */
export function invitesRoute(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  void body;
  const getForum = (forumId: string): Forum | null => {
    const reply = forumRoute("get", `/forums/${forumId}`, undefined, {}, me, people);
    return reply?.status === 200 ? (reply.data as { forum: Forum }).forum : null;
  };

  let m: RegExpMatchArray | null;

  if (method === "post" && (m = path.match(/^\/forums\/([^/]+)\/invites$/))) {
    const forumId = decodeURIComponent(m[1]);
    if (!getForum(forumId)) return error(404, "not_found", "That forum does not exist.");
    const existing = [...invites.values()].find(
      (i) => i.forumId === forumId && i.invitedBy.id === me.id && i.expiresAt > Date.now(),
    );
    const invite = existing ?? {
      code: newCode(),
      forumId,
      invitedBy: me,
      expiresAt: Date.now() + WEEK,
    };
    invites.set(invite.code, invite);
    return { status: 201, data: { code: invite.code, url: `${WEB_BASE}/invite/${invite.code}` } };
  }

  if (!path.startsWith("/invites/")) return null;

  // Seed the demo codes lazily, once the forum mock has its sample data.
  if (!invites.has("welcome")) {
    const list = forumRoute("get", "/forums", undefined, {}, me, people);
    const first = (list?.data as { forums?: Forum[] } | undefined)?.forums?.[0];
    if (first) {
      invites.set("welcome", {
        code: "welcome",
        forumId: first.id,
        invitedBy: people[0] ?? me,
        expiresAt: Number.MAX_SAFE_INTEGER,
      });
      invites.set("expired", {
        code: "expired",
        forumId: first.id,
        invitedBy: people[0] ?? me,
        expiresAt: 0,
      });
    }
  }

  const lookup = (raw: string): StoredInvite | Reply => {
    const invite = invites.get(decodeURIComponent(raw).toLowerCase());
    if (!invite) return error(404, "invite_not_found", "That invite link isn't valid.");
    if (invite.expiresAt <= Date.now()) return error(410, "invite_expired", "That invite has expired.");
    return invite;
  };

  if (method === "get" && (m = path.match(/^\/invites\/([^/]+)$/))) {
    const found = lookup(m[1]);
    if ("status" in found) return found;
    const forum = getForum(found.forumId);
    if (!forum) return error(410, "invite_expired", "That forum is no longer here.");
    return { status: 200, data: { forum, invitedBy: found.invitedBy } };
  }

  if (method === "post" && (m = path.match(/^\/invites\/([^/]+)\/accept$/))) {
    const found = lookup(m[1]);
    if ("status" in found) return found;
    const forum = getForum(found.forumId);
    if (!forum) return error(410, "invite_expired", "That forum is no longer here.");
    // Idempotent: joining twice would count you twice in the forum mock.
    if (!forum.viewerRole) {
      forumRoute("post", `/forums/${forum.id}/membership`, undefined, params, me, people);
    }
    return { status: 200, data: { forumId: forum.id } };
  }

  return null;
}
