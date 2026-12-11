import type { ApiAuthor } from "@/api/types";
import type { ApiNotification, NotificationPrefs, OutreachEvent } from "@/api/account";

/**
 * Sample data for the account endpoints (dev bypass only): notifications,
 * preferences, blocks, muted topics, standing, reports, outreach, uploads and
 * feed events. Mirrors the server contracts in server/src/modules/.
 */
type Reply = { status: number; data?: unknown };

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const state = {
  seeded: false,
  notifications: [] as ApiNotification[],
  prefs: { push: true, likes: true, replies: true, follows: true, community: true, daily: true } as NotificationPrefs,
  blocked: [] as (ApiAuthor & { blockedAt: string })[],
  muted: ["Politics"] as string[],
  outreach: [] as OutreachEvent[],
};

function seed(people: ApiAuthor[]) {
  if (state.seeded) return;
  state.seeded = true;
  const [a, b, c, d] = people;
  state.notifications = [
    { id: "n1", type: "reply", text: `${a?.displayName ?? "Ada"} replied: That's exactly how I felt last year.`, actors: a ? [a] : [], actorCount: 1, postId: "p1", forumId: null, channelId: null, read: false, createdAt: ago(4) },
    { id: "n2", type: "like", text: `${b?.displayName ?? "Ben"} and 4 others liked your post`, actors: b ? [b] : [], actorCount: 5, postId: "p1", forumId: null, channelId: null, read: false, createdAt: ago(35) },
    { id: "n3", type: "follow", text: `${c?.displayName ?? "Cara"} followed you`, actors: c ? [c] : [], actorCount: 1, postId: null, forumId: null, channelId: null, read: true, createdAt: ago(180) },
    { id: "n4", type: "forum_invite", text: `${d?.displayName ?? "Dan"} invited you to a forum`, actors: d ? [d] : [], actorCount: 1, postId: null, forumId: null, channelId: null, read: true, createdAt: ago(60 * 26) },
  ];
  state.blocked = people.slice(5, 6).map((p) => ({ ...p, blockedAt: ago(60 * 24 * 3) }));
  const soon = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  state.outreach = [
    {
      id: "o1",
      title: "Saturday breakfast at the shelter",
      summary: "Serve breakfast and sit with guests. No experience needed, just warmth.",
      partnerName: "Harbour House",
      publicLocation: "Meet at the station entrance",
      startsAt: soon(5),
      capacity: 12,
      status: "confirmed",
      needs: ["Serving", "Washing up", "Conversation"],
      safeguardingNote: "You'll always work in pairs. Under-18s need a parent's agreement.",
      minAge: 16,
      volunteerStatus: null,
      volunteerCount: 7,
    },
    {
      id: "o2",
      title: "Park clean-up and picnic",
      summary: "Two hours of litter picking, then lunch together.",
      partnerName: "Green Corners",
      publicLocation: "Main gate, Riverside Park",
      startsAt: soon(12),
      capacity: 30,
      status: "confirmed",
      needs: ["Litter picking", "Setting up lunch"],
      safeguardingNote: "Gloves and pickers provided. Stay with your group lead.",
      minAge: 13,
      volunteerStatus: null,
      volunteerCount: 11,
    },
  ];
}

export function accountRoute(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  _me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  seed(people);
  const input = (body ?? {}) as Record<string, unknown>;

  // Notifications
  if (method === "get" && path === "/notifications") {
    return { status: 200, data: { notifications: state.notifications, nextCursor: null, unread: state.notifications.filter((n) => !n.read).length } };
  }
  if (method === "post" && path === "/notifications/read") {
    const ids = Array.isArray(input.ids) ? (input.ids as string[]) : null;
    state.notifications = state.notifications.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n));
    return { status: 204 };
  }
  if (method === "get" && path === "/notifications/preferences") return { status: 200, data: state.prefs };
  if (method === "patch" && path === "/notifications/preferences") {
    state.prefs = { ...state.prefs, ...(input as Partial<NotificationPrefs>) };
    return { status: 200, data: state.prefs };
  }
  if (path === "/notifications/push-token") return { status: 204 };

  // Safety
  if (method === "get" && path === "/users/me/blocked") return { status: 200, data: { members: state.blocked } };
  const block = path.match(/^\/users\/([^/]+)\/block$/);
  if (block) {
    if (method === "delete") state.blocked = state.blocked.filter((p) => p.id !== block[1]);
    else {
      const person = people.find((p) => p.id === block[1]);
      if (person && !state.blocked.some((p) => p.id === person.id)) state.blocked.push({ ...person, blockedAt: new Date().toISOString() });
    }
    return { status: 204 };
  }
  if (method === "get" && path === "/users/me/muted-topics") return { status: 200, data: { topics: state.muted } };
  if (method === "post" && path === "/users/me/muted-topics") {
    const topic = String(input.topic ?? "");
    if (topic && !state.muted.includes(topic)) state.muted.unshift(topic);
    return { status: 204 };
  }
  const unmute = path.match(/^\/users\/me\/muted-topics\/(.+)$/);
  if (method === "delete" && unmute) {
    const topic = decodeURIComponent(unmute[1]!).toLowerCase();
    state.muted = state.muted.filter((t) => t.toLowerCase() !== topic);
    return { status: 204 };
  }
  if (method === "get" && path === "/users/me/standing") {
    return { status: 200, data: { state: "good", strikes: 0, explanation: "Your account is in good standing." } };
  }
  if (method === "post" && path === "/reports") return { status: 201, data: { ok: true } };
  if (method === "delete" && path === "/users/me") return { status: 204 };

  // Outreach
  if (method === "get" && path === "/outreach") return { status: 200, data: { events: state.outreach } };
  const volunteer = path.match(/^\/outreach\/([^/]+)\/volunteer$/);
  if (volunteer) {
    state.outreach = state.outreach.map((e) =>
      e.id !== volunteer[1]
        ? e
        : method === "delete"
          ? { ...e, volunteerStatus: null, volunteerCount: Math.max(0, e.volunteerCount - 1) }
          : { ...e, volunteerStatus: "requested", volunteerCount: e.volunteerCount + 1 },
    );
    return method === "delete" ? { status: 204 } : { status: 201, data: { status: "requested" } };
  }

  // Uploads: no storage in dev; the app keeps using the local file.
  if (method === "post" && path === "/media/uploads") {
    return { status: 503, data: { error: { code: "media_unavailable", message: "Uploads need the real server." } } };
  }

  // Feed learning: accepted and dropped.
  if (method === "post" && path === "/feed/events") return { status: 202 };
  if (path === "/feed/settings") {
    return method === "get" ? { status: 200, data: { personalized: true, interests: [] } } : { status: 204 };
  }
  if (path === "/feed/interests" || path === "/feed/reset") return { status: 204 };
  if (method === "put" && path === "/users/me/age") return null; // handled by the ages mock

  void params;
  return null;
}
