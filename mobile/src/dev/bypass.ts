import axios, {
  type AxiosAdapter,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import { topicImage } from "@/data/topic-images";
import type { ApiAuthor, ApiPost, ApiProfile, PostKind } from "@/api/types";
import { forumRoute } from "./bypass-forums";
import { dailyRoute } from "./bypass-daily";
import { reactionsRoute } from "./bypass-reactions";
import { invitesRoute } from "./bypass-invites";
import { channelsRoute } from "./bypass-channels";
import { creatorsRoute } from "./bypass-creators";
import { agesRoute } from "./bypass-ages";
import { accountRoute } from "./bypass-account";

/**
 * Development bypass: run every screen without a backend or an account.
 *
 * Turn it on with `EXPO_PUBLIC_DEV_BYPASS=1` in `mobile/.env`, then restart
 * Metro. It is gated on `__DEV__` as well, so a release build can never ship
 * with it on, whatever the env says.
 *
 * When on: the API client answers from the in-memory data in this file. The
 * full first-run journey still runs — onboarding, welcome, sign up / log in —
 * and any email and password are accepted, signing you in as the demo user.
 * Likes, saves, new posts and deletes all work and persist until reload.
 * Requests this file does not handle go to the real server as normal.
 */
export const DEV_BYPASS = __DEV__ && process.env.EXPO_PUBLIC_DEV_BYPASS === "1";

/* ---------------------------------------------------------------- data ---- */

const person = (
  id: string,
  handle: string,
  displayName: string,
  avatarColor: string,
  bio = "",
): ApiAuthor => ({ id, handle, displayName, bio, avatarUrl: null, avatarColor });

export const demoMe = {
  ...person("u-me", "eltonmorden", "Elton Morden", "#2F7A1F"),
  email: "demo@speakup.local",
  isDiscoverable: true,
  standing: { state: "good", strikes: 0 },
};

const people = [
  person("u-ama", "AmaOwusu", "Ama Owusu", "#EC5800", "Asking honest questions out loud."),
  person("u-kofi", "KofiMensah", "Kofi Mensah", "#2B2B6B", "Youth pastor. Dad of three."),
  person("u-esi", "EsiAddo", "Esi Addo", "#BCE7E1", "Teacher, reader, still learning."),
  person("u-joel", "JoelK", "Joel K.", "#E7DDFC"),
];

/**
 * The same Unsplash photos the topic cards use. The seed only picks which
 * photo; size sets the shape.
 */
const photo = (seed: string, width: number, height: number) => ({
  kind: "photo" as const,
  url: topicImage(seed),
  posterUrl: null,
  width,
  height,
  durationMs: null,
  status: "ready" as const,
  alt: "",
});

let clock = Date.now();
function post(
  author: ApiAuthor | null,
  kind: PostKind,
  body: string,
  extra: Partial<ApiPost> = {},
): ApiPost {
  clock -= 1000 * 60 * 47;
  return {
    id: `p-${Math.random().toString(36).slice(2, 10)}`,
    author,
    isAnonymous: author === null,
    kind,
    body,
    topic: null,
    scripture: null,
    media: [],
    poll: null,
    parentId: null,
    rootId: null,
    replyAudience: "everyone",
    counts: { likes: Math.floor(Math.random() * 300), replies: Math.floor(Math.random() * 60), reposts: 0 },
    createdAt: new Date(clock).toISOString(),
    viewer: { liked: false, saved: false, isAuthor: author?.id === demoMe.id, votedOptionId: null },
    ...extra,
  };
}

const [ama, kofi, esi, joel] = people;

let store: ApiPost[] = [
  post(esi, "thought", "3 things your kids' shows teach them without saying it\n---\n1. The adults are clueless. Every problem gets solved by kids who ignore them.\n---\n2. Feelings decide what's true. If it feels right, it is right.\n---\n3. Being liked matters most. Whoever is popular wins.\n---\nWatch one episode with them this week and ask: what was this really saying?", { topic: "Family" }),
  post(ama, "question", "Is it okay to doubt and still believe?", { topic: "Honest faith" }),
  post(kofi, "thought", "Small acts, done together, at home, at school, online.", {
    topic: "Beyond the walls",
    media: [photo("speakup-door", 800, 1200)],
  }),
  post(null, "question", "How do I talk to my parents about what I'm watching?", { topic: "Family" }),
  post(esi, "thought", "Your word is a lamp to my feet and a light to my path.", {
    scripture: "Psalm 119:105",
    topic: "Scripture",
  }),
  post(joel, "testimony", "Walked into youth group angry. Walked out with friends.", {
    topic: "Testimony",
    media: [photo("speakup-hands", 900, 900), photo("speakup-street", 900, 900), photo("speakup-sky", 900, 900)],
  }),
  post(ama, "poll", "Where do you feel the most pressure to stay quiet?", {
    topic: "Culture",
    poll: {
      endsAt: null,
      options: [
        { id: "o1", text: "School", votes: 41 },
        { id: "o2", text: "Online", votes: 77 },
        { id: "o3", text: "Family", votes: 19 },
      ],
    },
  }),
  post(joel, "question", "Before you scroll today, ask yourself:\n---\nWho made this, and what do they want me to believe?\n---\nWould I say this out loud to someone I respect?\n---\nWhat would change if I didn't see this at all?", { topic: "Culture" }),
  post(kofi, "prayer", "Praying for every student walking into a new term this week.", {
    topic: "Prayer",
  }),
  post(esi, "thought", "What the kids watched today", { topic: "Family", media: [photo("speakup-screen", 800, 1000)] }),
  post(demoMe, "thought", "Who decided this is normal now?"),
  post(joel, "thought", "Faith that stays inside a building isn't enough.", {
    topic: "Beyond the walls",
    media: [photo("speakup-city", 900, 1300)],
  }),
  post(null, "question", "Where do I even start reading the Bible?", { topic: "Scripture" }),
  post(ama, "thought", "Convictions that survive the group chat.", { topic: "Culture", media: [photo("speakup-chat", 800, 900)] }),
  post(kofi, "testimony", "Someone shared their story. I found the courage to share mine.", {
    topic: "Testimony",
  }),
  post(esi, "thought", "Light doesn't argue with darkness. It simply shows up.", {
    topic: "Honest faith",
    media: [photo("speakup-light", 800, 1100)],
  }),
];

const replies: Record<string, ApiPost[]> = {};

/* -------------------------------------------------------------- routes ---- */

type Reply = { status: number; data?: unknown };

const page = (posts: ApiPost[]) => ({ posts, nextCursor: null });
const find = (id: string) => store.find((p) => p.id === id);
const byHandle = (handle: string) =>
  [demoMe, ...people].find((u) => u.handle.toLowerCase() === handle.toLowerCase());

function profile(user: ApiAuthor): ApiProfile {
  const isMe = user.id === demoMe.id;
  return {
    ...user,
    counts: {
      followers: isMe ? 0 : 128,
      following: isMe ? 2 : 64,
      posts: store.filter((p) => p.author?.id === user.id).length,
    },
    viewer: { isMe, isFollowing: false, followsYou: false, isBlocked: false },
  };
}

function patch(id: string, update: (p: ApiPost) => ApiPost) {
  store = store.map((p) => (p.id === id ? update(p) : p));
}

function route(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown> = {},
): Reply | null {
  // Feature mocks live in their own files; the first that answers wins.
  for (const handler of [agesRoute, accountRoute, forumRoute, dailyRoute, reactionsRoute, invitesRoute, channelsRoute, creatorsRoute]) {
    const reply = handler(method, path, body, params, demoMe, people);
    if (reply) return reply;
  }
  let m: RegExpMatchArray | null;

  // Auth: any credentials work, so the welcome → sign in/up flow is testable.
  if (method === "post" && /^\/auth\/(login|register|google|apple)$/.test(path)) {
    const input = (body ?? {}) as { displayName?: string; handle?: string; email?: string };
    if (path === "/auth/register") {
      if (input.displayName) demoMe.displayName = input.displayName;
      if (input.handle) demoMe.handle = input.handle;
      if (input.email) demoMe.email = input.email;
    }
    return {
      status: path === "/auth/register" ? 201 : 200,
      data: { user: demoMe, accessToken: "dev-access", refreshToken: "dev-refresh" },
    };
  }
  if (method === "post" && path === "/auth/refresh") {
    return { status: 200, data: { accessToken: "dev-access", refreshToken: "dev-refresh" } };
  }
  if (method === "post" && /^\/auth\/(logout|logout-all|forgot-password)$/.test(path)) {
    return { status: path === "/auth/forgot-password" ? 200 : 204, data: { ok: true } };
  }

  if (method === "get" && path === "/users/me") return { status: 200, data: { user: demoMe } };
  if (method === "get" && path === "/users/me/profile") return { status: 200, data: { profile: profile(demoMe) } };
  if (method === "patch" && path === "/users/me") {
    Object.assign(demoMe, body as object);
    return { status: 200, data: { user: demoMe } };
  }

  if (method === "get" && path === "/search") {
    const q = String(params.q ?? "").toLowerCase();
    const starts = (v: string) => v.toLowerCase().startsWith(q);
    return {
      status: 200,
      data: {
        people: people.filter((p) => starts(p.handle) || p.displayName.toLowerCase().split(" ").some(starts)).map((p) => ({ ...p, viewerFollowing: false })),
        topics: [],
        posts: params.type === "people" ? [] : store.filter((p) => p.body.toLowerCase().includes(q)),
      },
    };
  }
  if (method === "get" && (path === "/posts/explore" || path === "/posts/feed")) {
    const topic = typeof params.topic === "string" ? params.topic.toLowerCase() : null;
    return {
      status: 200,
      data: page(topic ? store.filter((p) => p.topic?.toLowerCase() === topic) : store),
    };
  }
  if (method === "get" && path === "/posts/saved/mine") {
    return { status: 200, data: { posts: store.filter((p) => p.viewer?.saved) } };
  }
  if (method === "get" && (m = path.match(/^\/posts\/author\/([^/]+)$/))) {
    const handle = decodeURIComponent(m[1]).toLowerCase();
    return {
      status: 200,
      data: page(store.filter((p) => !p.isAnonymous && p.author?.handle.toLowerCase() === handle)),
    };
  }
  if (method === "post" && path === "/posts") {
    const input = body as Partial<ApiPost> & { pollOptions?: string[]; isAnonymous?: boolean };
    const created = post(input.isAnonymous ? null : demoMe, (input.kind as PostKind) ?? "thought", input.body ?? "", {
      topic: input.topic ?? null,
      scripture: input.scripture ?? null,
      parentId: input.parentId ?? null,
      createdAt: new Date().toISOString(),
      counts: { likes: 0, replies: 0, reposts: 0 },
      viewer: { liked: false, saved: false, isAuthor: true, votedOptionId: null },
      poll: input.pollOptions
        ? { endsAt: null, options: input.pollOptions.map((text, i) => ({ id: `n${i}`, text, votes: 0 })) }
        : null,
    });
    if (created.parentId) {
      (replies[created.parentId] ??= []).push(created);
      patch(created.parentId, (p) => ({ ...p, counts: { ...p.counts, replies: p.counts.replies + 1 } }));
    } else {
      store = [created, ...store];
    }
    return { status: 201, data: { post: created } };
  }
  if (/^\/posts\/[^/]+\/feedback$/.test(path)) return { status: 204 };
  if ((m = path.match(/^\/posts\/([^/]+)\/(like|save)$/))) {
    const [, id, action] = m;
    const on = method === "post";
    patch(id, (p) => ({
      ...p,
      counts:
        action === "like" && p.viewer?.liked !== on
          ? { ...p.counts, likes: p.counts.likes + (on ? 1 : -1) }
          : p.counts,
      viewer: p.viewer ? { ...p.viewer, [action === "like" ? "liked" : "saved"]: on } : p.viewer,
    }));
    return { status: 204 };
  }
  if (method === "get" && (m = path.match(/^\/posts\/([^/]+)\/replies$/))) {
    return { status: 200, data: page(replies[m[1]] ?? []) };
  }
  if ((m = path.match(/^\/posts\/([^/]+)$/))) {
    const found = find(m[1]) ?? Object.values(replies).flat().find((p) => p.id === m![1]);
    if (method === "delete") {
      store = store.filter((p) => p.id !== m![1]);
      return { status: 204 };
    }
    if (method === "get") {
      return found
        ? { status: 200, data: { post: found } }
        : { status: 404, data: { error: { code: "not_found", message: "That post does not exist." } } };
    }
  }

  if ((m = path.match(/^\/users\/([^/]+)\/follow$/))) return { status: 204 };
  if (method === "get" && (m = path.match(/^\/users\/by-id\/([^/]+)$/))) {
    const user = [demoMe, ...people].find((u) => u.id === m![1]);
    return user
      ? { status: 200, data: { profile: profile(user) } }
      : { status: 404, data: { error: { code: "not_found", message: "That profile does not exist." } } };
  }
  if (method === "get" && (m = path.match(/^\/users\/([^/]+)$/))) {
    const user = byHandle(decodeURIComponent(m[1]));
    return user
      ? { status: 200, data: { profile: profile(user) } }
      : { status: 404, data: { error: { code: "not_found", message: "That profile does not exist." } } };
  }

  return null;
}

/* ------------------------------------------------------------- adapter ---- */

/** Swaps the instance's transport for one that answers from the data above. */
export function installBypass(instance: AxiosInstance) {
  const network = axios.getAdapter(axios.defaults.adapter) as AxiosAdapter;

  instance.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const path = (config.url ?? "").split("?")[0];
    const body = typeof config.data === "string" ? JSON.parse(config.data || "null") : config.data;
    const reply = route((config.method ?? "get").toLowerCase(), path, body, config.params ?? {});
    if (!reply) return network(config);

    // A short delay so loading states are visible, like a real request.
    await new Promise((resolve) => setTimeout(resolve, 250));
    const response: AxiosResponse = {
      data: reply.data ?? "",
      status: reply.status,
      statusText: String(reply.status),
      headers: {},
      config,
    };
    if (reply.status >= 400) {
      throw new axios.AxiosError("Bypass error", String(reply.status), config, null, response);
    }
    return response;
  };
}
