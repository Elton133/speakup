import type { ApiAuthor } from "@/api/types";
import type { ChannelMessage, Forum, ForumCategory, ForumChannel, ForumRole } from "@/api/forums";

/**
 * Sample forums for the development bypass (see dev/bypass.ts). Everything is
 * in memory: creating forums and channels, joining, and sending messages all
 * work until the app reloads.
 */

const CATEGORIES: ForumCategory[] = [
  { id: "religion", name: "Religion & Spirituality", description: "Faith, belief, doubt and meaning.", color: "#C2690A" },
  { id: "family", name: "Family & Parenting", description: "Raising children and the people we come home to.", color: "#D9485F" },
  { id: "technology", name: "Technology & Innovation", description: "Apps, AI and what's being built.", color: "#3D7BE0" },
  { id: "society", name: "Society & Social Issues", description: "The issues shaping how we live together.", color: "#E06A3D" },
  { id: "growth", name: "Personal Development", description: "Habits, purpose and becoming who you want to be.", color: "#EC5800" },
];

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
let seq = 0;
const id = (prefix: string) => `${prefix}-${++seq}`;

type Store = {
  forums: Forum[];
  messages: Record<string, ChannelMessage[]>;
  /** forumId → userId → role */
  roles: Record<string, Record<string, ForumRole>>;
  /** channelId → typical number of people in it; presence drifts around this. */
  baseline: Record<string, number>;
  /** channelIds where someone tends to be typing. */
  chatty: Set<string>;
  /** Other people's names, for "typing". */
  names: string[];
  lastDrift: number;
};

let store: Store | null = null;

function channel(forumId: string, name: string, topic: string, minutesAgo: number): ForumChannel {
  return {
    id: id("ch"),
    forumId,
    name,
    topic,
    lastMessageAt: ago(minutesAgo),
    messageCount: 0,
    activeNow: 0,
    typing: [],
  };
}

function seed(me: ApiAuthor, people: ApiAuthor[]): Store {
  const [ama, kofi, esi, joel] = people;
  const make = (
    categoryId: string,
    name: string,
    description: string,
    color: string,
    owner: ApiAuthor,
    mods: ApiAuthor[],
    channels: [string, string][],
    members: number,
  ): Forum => {
    const forumId = id("forum");
    return {
      id: forumId,
      categoryId,
      name,
      description,
      color,
      avatarUrl: null,
      coverUrl: null,
      memberCount: members,
      moderators: [
        { ...owner, role: "owner" },
        ...mods.map((m) => ({ ...m, role: "moderator" as const })),
      ],
      channels: channels.map(([n, t], i) => channel(forumId, n, t, 5 + i * 47)),
      createdAt: ago(60 * 24 * 30),
      viewerRole: null,
      activeNow: 0,
      liveChannelId: null,
    };
  };

  const forums = [
    make("religion", "Honest Questions", "Ask the hard ones. Answer from Scripture, with grace.", "#C2690A", ama, [esi],
      [["general", "Start here"], ["doubt-and-faith", "When believing is hard"], ["bible-study", "This week: Romans 12"]], 1240),
    make("religion", "Morning Light", "A verse and a reflection every morning, together.", "#B7791F", esi, [],
      [["today", "Today's verse"], ["prayer-requests", "Bring them here"]], 860),
    make("family", "Parents Paying Attention", "What our kids are watching, and how we talk about it.", "#D9485F", kofi, [ama],
      [["general", "Introductions"], ["screens-and-shows", "Shows, games, apps"], ["conversations", "Scripts that worked"]], 2310),
    make("society", "Culture Watch", "Naming what the culture teaches, and answering it with truth.", "#2B6CB0", joel, [kofi],
      [["general", "What are you seeing?"], ["school", "Curriculum and classrooms"], ["online", "Feeds and trends"]], 3105),
    make("growth", "Campus Lights", "Students carrying faith into school, uni and online.", "#0F7A6C", esi, [joel],
      [["general", "Who's here"], ["outreach", "Plans for this term"]], 980),
    make("growth", "Teen Talk", "A moderated space for teens to ask and be heard.", "#2F855A", kofi, [esi, ama],
      [["general", "Say hi"], ["questions", "Anything on your mind"]], 640),
  ];

  // You lead one forum and have joined another, so every role is visible.
  forums[1].moderators = [{ ...me, role: "owner" }, ...forums[1].moderators.slice(1)];
  forums[1].viewerRole = "owner";
  forums[0].viewerRole = "member";

  const lines: [ApiAuthor, string][] = [
    [ama, "Welcome in. Ask anything — no question is too small here."],
    [esi, "Reading Romans 12 this week. Verse 2 keeps stopping me."],
    [joel, "\"Do not be conformed to this world.\" Easier said than done at school 😅"],
    [kofi, "That's exactly why we're here. Let's talk about what conforming looks like right now."],
    [ama, "For me it's staying quiet when everyone laughs at faith."],
  ];
  const messages: Record<string, ChannelMessage[]> = {};
  for (const forum of forums) {
    for (const ch of forum.channels) {
      const list = lines.map(([author, body], i) => ({
        id: id("msg"),
        channelId: ch.id,
        author,
        body,
        createdAt: ago(5 + (lines.length - i) * 9),
        replyTo: null,
      }));
      // Newest first, as the API returns them.
      messages[ch.id] = list.reverse();
      ch.messageCount = list.length;
    }
  }
  // Typical presence per channel, in seed order. Some forums are busy, one is quiet.
  const busy = [[6, 3, 2], [2, 0], [9, 4, 1], [12, 5, 3], [0, 0], [3, 1]];
  const baseline: Record<string, number> = {};
  forums.forEach((forum, f) =>
    forum.channels.forEach((ch, c) => {
      baseline[ch.id] = busy[f]?.[c] ?? 0;
    }),
  );
  const chatty = new Set([forums[3].channels[0].id, forums[2].channels[1].id]);
  const s: Store = {
    forums,
    messages,
    roles: {},
    baseline,
    chatty,
    names: people.filter((p) => p.id !== me.id).map((p) => p.displayName),
    lastDrift: 0,
  };
  drift(s, true);
  return s;
}

const rand = (n: number) => Math.floor(Math.random() * n);

/**
 * Nudges presence a little, at most every few seconds, so polling shows people
 * coming and going without the numbers jumping around.
 */
function drift(s: Store, force = false) {
  const now = Date.now();
  if (!force && now - s.lastDrift < 4000) return;
  s.lastDrift = now;
  for (const forum of s.forums) {
    let total = 0;
    let busiest: ForumChannel | null = null;
    for (const ch of forum.channels) {
      const base = s.baseline[ch.id] ?? 0;
      if (base === 0) {
        ch.activeNow = Math.random() < 0.1 ? 1 : 0;
      } else {
        const next = ch.activeNow + rand(3) - 1;
        ch.activeNow = Math.min(base + 3, Math.max(Math.max(1, base - 2), next || base));
      }
      if (s.chatty.has(ch.id) && s.names.length > 0 && ch.activeNow > 0 && Math.random() < 0.75) {
        const count = 1 + rand(Math.min(2, s.names.length));
        const start = rand(s.names.length);
        ch.typing = Array.from({ length: count }, (_, i) => s.names[(start + i) % s.names.length]);
      } else {
        ch.typing = [];
      }
      total += ch.activeNow;
      if (ch.activeNow > 0 && (!busiest || ch.activeNow > busiest.activeNow)) busiest = ch;
    }
    // A few more are browsing the forum without being in a channel.
    forum.activeNow = total > 0 ? total + (forum.memberCount % 3) : 0;
    forum.liveChannelId = busiest?.id ?? null;
  }
}

type Reply = { status: number; data?: unknown };

export function forumRoute(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  const reply = route(method, path, body, params, me, people);
  // The store is mutated in place; hand out copies so React Query sees changes.
  return reply && reply.data !== undefined
    ? { ...reply, data: JSON.parse(JSON.stringify(reply.data)) }
    : reply;
}

function route(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  if (!path.startsWith("/forums")) return null;
  store ??= seed(me, people);
  const s = store;
  if (method === "get") drift(s);
  let m: RegExpMatchArray | null;
  const find = (forumId: string) => s.forums.find((f) => f.id === forumId);
  const notFound = { status: 404, data: { error: { code: "not_found", message: "That forum does not exist." } } };

  if (method === "get" && path === "/forums/categories") return { status: 200, data: { categories: CATEGORIES } };
  if (method === "get" && path === "/forums/mine") {
    return { status: 200, data: { forums: s.forums.filter((f) => f.viewerRole) } };
  }
  if (method === "get" && path === "/forums/live") {
    const live = s.forums.filter((f) => f.activeNow > 0).sort((a, b) => b.activeNow - a.activeNow);
    return { status: 200, data: { forums: live } };
  }
  if (method === "get" && path === "/forums") {
    const category = typeof params.category === "string" ? params.category : null;
    return {
      status: 200,
      data: { forums: s.forums.filter((f) => !category || f.categoryId === category), nextCursor: null },
    };
  }
  if (method === "post" && path === "/forums") {
    const input = body as { name: string; description: string; categoryId: string; channels: string[] };
    const forumId = id("forum");
    const category = CATEGORIES.find((c) => c.id === input.categoryId) ?? CATEGORIES[0];
    const forum: Forum = {
      id: forumId,
      categoryId: category.id,
      name: input.name,
      description: input.description,
      color: category.color,
      avatarUrl: null,
      coverUrl: null,
      memberCount: 1,
      moderators: [{ ...me, role: "owner" }],
      channels: (input.channels.length ? input.channels : ["general"]).map((n) => channel(forumId, n, "", 0)),
      createdAt: new Date().toISOString(),
      viewerRole: "owner",
      activeNow: 0,
      liveChannelId: null,
    };
    for (const ch of forum.channels) s.messages[ch.id] = [];
    s.forums = [forum, ...s.forums];
    return { status: 201, data: { forum } };
  }
  if ((m = path.match(/^\/forums\/([^/]+)\/membership$/))) {
    const forum = find(m[1]);
    if (!forum) return notFound;
    const join = method === "post";
    if (forum.viewerRole !== "owner") {
      forum.viewerRole = join ? "member" : null;
      forum.memberCount += join ? 1 : -1;
    }
    return { status: 204 };
  }
  if (method === "post" && (m = path.match(/^\/forums\/([^/]+)\/channels$/))) {
    const forum = find(m[1]);
    if (!forum) return notFound;
    if (forum.viewerRole !== "owner" && forum.viewerRole !== "moderator") {
      return { status: 403, data: { error: { code: "forbidden", message: "Only the people in charge can add channels." } } };
    }
    const input = body as { name: string; topic: string };
    const ch = channel(forum.id, input.name, input.topic ?? "", 0);
    forum.channels = [...forum.channels, ch];
    s.messages[ch.id] = [];
    return { status: 201, data: { channel: ch } };
  }
  if ((m = path.match(/^\/forums\/([^/]+)\/channels\/([^/]+)\/messages$/))) {
    const forum = find(m[1]);
    const ch = forum?.channels.find((c) => c.id === m![2]);
    if (!forum || !ch) return notFound;
    if (method === "get") return { status: 200, data: { messages: s.messages[ch.id] ?? [], nextCursor: null } };
    if (method === "post") {
      const input = body as { body: string; replyToId?: string };
      const replied = input.replyToId ? s.messages[ch.id]?.find((x) => x.id === input.replyToId) : null;
      const message: ChannelMessage = {
        id: id("msg"),
        channelId: ch.id,
        author: me,
        body: input.body,
        createdAt: new Date().toISOString(),
        replyTo: replied ? { id: replied.id, authorName: replied.author.displayName, body: replied.body } : null,
      };
      s.messages[ch.id] = [message, ...(s.messages[ch.id] ?? [])];
      ch.lastMessageAt = message.createdAt;
      ch.messageCount += 1;
      return { status: 201, data: { message } };
    }
  }
  if (method === "get" && (m = path.match(/^\/forums\/([^/]+)$/))) {
    const forum = find(m[1]);
    return forum ? { status: 200, data: { forum } } : notFound;
  }
  return null;
}
