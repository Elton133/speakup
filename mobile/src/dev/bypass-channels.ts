import type { ApiAuthor, ApiMedia, ReactionType } from "@/api/types";
import type {
  BroadcastChannel,
  ChannelComment,
  ChannelKind,
  ChannelSummary,
  ChannelUpdate,
} from "@/api/channels";
import { creatorPeople, img, setCreatorChannelHook, setCreatorFollowing, type IMG } from "./bypass-creators";

type Reply = { status: number; data?: unknown };

/**
 * Sample broadcast channels for the development bypass (see dev/bypass.ts).
 * In memory: following, posting (the demo user is an admin of Table Talk
 * Parents, so the composer shows there), reactions and comments all work
 * until reload.
 */

type Store = {
  channels: BroadcastChannel[];
  updates: Record<string, ChannelUpdate[]>;
  comments: Record<string, ChannelComment[]>;
};

let store: Store | null = null;
let seq = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${++seq}`;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const photo = (key: keyof typeof IMG, w = 1000, h = 1250): ApiMedia => ({
  kind: "photo",
  url: img(key, w, h),
  posterUrl: null,
  width: w,
  height: h,
  durationMs: null,
  status: "ready",
  alt: "",
});

const summary = (c: BroadcastChannel): ChannelSummary => ({
  id: c.id,
  name: c.name,
  handle: c.handle,
  color: c.color,
  avatarUrl: c.avatarUrl,
  verified: c.verified,
  kind: c.kind,
});

function seed(me: ApiAuthor, people: ApiAuthor[]): Store {
  const [ama, kofi, esi, joel] = people;
  const { nana, frame, efua, tobi, lena, table, grace } = creatorPeople;

  const channel = (
    id: string,
    owner: ApiAuthor,
    kind: ChannelKind,
    name: string,
    description: string,
    color: string,
    followers: number,
    extra: Partial<BroadcastChannel> = {},
  ): BroadcastChannel => ({
    id,
    name,
    handle: owner.handle,
    description,
    color,
    avatarUrl: owner.avatarUrl,
    coverUrl: null,
    owner,
    admins: [],
    followerCount: followers,
    viewerFollowing: false,
    verified: false,
    kind,
    creatorId: kind === "creator" ? owner.id : null,
    ...extra,
  });

  const channels: BroadcastChannel[] = [
    channel("ch-nana", nana, "creator", "Nana Adjei", "New songs first, voice memos from the kitchen, and the stories behind the lyrics.", "#EC5800", 12_840, {
      verified: true,
      viewerFollowing: true,
      coverUrl: img("concert", 1200, 600),
    }),
    channel("ch-kofi", kofi, "leader", "Youth Nights with Kofi", "What we're talking about at Friday youth nights, so parents and leaders can keep the conversation going at home.", "#2B2B6B", 2_116, {
      viewerFollowing: true,
      coverUrl: img("youth", 1200, 600),
      handle: "YouthNights",
    }),
    channel("ch-frame", frame, "creator", "Frame House", "A film collective. Premieres, behind the scenes, and calls for extras.", "#1B1B3A", 8_310, {
      verified: true,
      coverUrl: img("night", 1200, 600),
      admins: [joel],
    }),
    channel("ch-efua", efua, "creator", "Efua Boateng", "A poem most Sundays. Sometimes a voice note of me reading it.", "#7A2E4A", 5_402, {
      verified: true,
      coverUrl: img("hands", 1200, 600),
    }),
    channel("ch-table", table, "movement", "Table Talk Parents", "One question for the dinner table, every Monday. Tried by 3,000 families and counting.", "#D9485F", 3_947, {
      viewerFollowing: true,
      verified: true,
      coverUrl: img("family", 1200, 600),
      admins: [esi, me],
    }),
    channel("ch-grace", grace, "ministry", "Grace City", "Sunday notes, ways to serve this week, and prayer we can carry together.", "#C2690A", 1_480, {
      coverUrl: img("chapel", 1200, 600),
      admins: [ama],
    }),
    channel("ch-tobi", tobi, "creator", "Tobi Adeyemi", "Drawings in progress. New ones on Thursdays.", "#1F3B2D", 96, {
      coverUrl: img("street", 1200, 600),
    }),
    channel("ch-lena", lena, "creator", "Lena Osei", "Posters and photographs for things worth noticing.", "#3A6B66", 41, {}),
    channel("ch-esi", esi, "creator", "Esi Addo", "Classroom light, before the kids arrive.", "#BCE7E1", 128, {}),
  ];

  const u = (
    channelId: string,
    minutes: number,
    body: string,
    media: ApiMedia[] = [],
    reactions: Partial<Record<ReactionType, number>> = {},
    commentCount = 0,
    author?: ApiAuthor,
  ): ChannelUpdate => ({
    id: nextId("upd"),
    channelId,
    author: author ?? null,
    body,
    media,
    createdAt: ago(minutes),
    reactions,
    commentCount,
    viewerReaction: null,
  });

  const updates: Record<string, ChannelUpdate[]> = {
    "ch-nana": [
      u("ch-nana", 35, "Slow Morning is out. I wrote it the week I deleted three apps and heard myself think again. Headphones on, phone face down 🎧", [photo("sunrise")], { needed: 214, with_you: 88 }, 46),
      u("ch-nana", 60 * 26, "Rehearsal tonight. Which old one should I bring back for Saturday?", [photo("concert")], { with_you: 61 }, 112),
      u("ch-nana", 60 * 72, "A voice memo from the kitchen. Rough, honest, possibly a song.", [], { helped: 19, needed: 40 }, 9),
    ],
    "ch-kofi": [
      u("ch-kofi", 90, "Friday's question: what did a show this week try to teach you without saying it? Ask your teen over dinner and just listen.", [photo("youth")], { helped: 134, with_you: 22 }, 31),
      u("ch-kofi", 60 * 30, "Thank you for the snacks, the lifts, and the patience. 63 students on Friday. Some of them talked for the first time.", [photo("friends")], { with_you: 98, needed: 17 }, 14),
    ],
    "ch-frame": [
      u("ch-frame", 50, "The Quiet premieres tonight. A boy stops filming everything and starts noticing. Set a reminder and watch it with someone.", [photo("night", 1000, 1400)], { with_you: 304, needed: 95 }, 77, joel),
      u("ch-frame", 60 * 50, "Looking for 20 extras for a market scene. Saturday morning, Makola. Bring a friend and a story.", [photo("crowd")], { helped: 12 }, 23),
    ],
    "ch-efua": [
      u("ch-efua", 60 * 5, "Small Hours\n\nThe phone glows like a second moon.\nI ask it who I am.\nIt answers with a thousand faces,\nnone of them mine.", [], { needed: 412, with_you: 170 }, 58),
      u("ch-efua", 60 * 80, "Reading at the library on Thursday, 6pm. Come say hi, bring a poem of your own if you're brave.", [photo("study")], { with_you: 40 }, 6),
    ],
    "ch-table": [
      u("ch-table", 20, "This week's dinner question: \"When did you last change your mind about something?\" Parents go first. 🍽️", [photo("table")], { helped: 520, with_you: 133 }, 204, esi),
      u("ch-table", 60 * 24 * 7, "Last week's favourite answer from a 9-year-old: \"When I found out ads are paid.\" Keep them coming.", [], { with_you: 280, helped: 64 }, 97),
    ],
    "ch-grace": [
      u("ch-grace", 60 * 3, "Sunday notes: Light doesn't argue with darkness. It simply shows up. Three ways to show up this week, inside.", [photo("worship")], { needed: 77 }, 12, ama),
      u("ch-grace", 60 * 40, "Food drive Saturday, 9–12. We need drivers more than anything.", [photo("hands")], { with_you: 45 }, 8),
    ],
    "ch-tobi": [
      u("ch-tobi", 60 * 8, "Ink week, day 4. People waiting at a bus stop, all looking down but one.", [photo("people")], { with_you: 7 }, 2),
    ],
    "ch-lena": [
      u("ch-lena", 60 * 12, "New poster series: three questions to ask any ad. Free to print for your classroom.", [photo("valley")], { helped: 9 }, 1),
    ],
    "ch-esi": [],
  };

  const comments: Record<string, ChannelComment[]> = {};
  for (const list of Object.values(updates)) {
    for (const update of list.slice(0, 1)) {
      comments[update.id] = [
        { id: nextId("cm"), updateId: update.id, author: ama, body: "Needed this today. Thank you.", createdAt: ago(12) },
        { id: nextId("cm"), updateId: update.id, author: joel, body: "Sharing this with my small group.", createdAt: ago(8) },
      ];
    }
  }

  return { channels, updates, comments };
}

function db(me: ApiAuthor, people: ApiAuthor[]) {
  store ??= seed(me, people);
  return store;
}

const notFound = (message: string): Reply => ({
  status: 404,
  data: { error: { code: "not_found", message } },
});

function viewerCanPost(c: BroadcastChannel, me: ApiAuthor) {
  return c.owner.id === me.id || c.admins.some((a) => a.id === me.id);
}

function withViewer(c: BroadcastChannel, me: ApiAuthor): BroadcastChannel {
  const updates = store?.updates[c.id] ?? [];
  return { ...c, viewerCanPost: viewerCanPost(c, me), lastUpdateAt: updates[0]?.createdAt ?? null };
}

function withChannel(update: ChannelUpdate): ChannelUpdate {
  const c = store?.channels.find((x) => x.id === update.channelId);
  return c ? { ...update, channel: summary(c) } : update;
}

/* -------------------------------------------------------------- routes ---- */

let hookInstalled = false;

/** Sample data for the channels endpoints (dev bypass only). */
export function channelsRoute(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  if (!hookInstalled) {
    hookInstalled = true;
    // Applying as a creator opens a channel for them, as the server will.
    setCreatorChannelHook((creator) => {
      const s = db(me, people);
      const id = `ch-${creator.userId}`;
      if (!s.channels.some((c) => c.id === id)) {
        s.channels = [
          {
            id,
            name: creator.user.displayName,
            handle: creator.user.handle,
            description: creator.tagline,
            color: creator.user.avatarColor,
            avatarUrl: creator.user.avatarUrl,
            coverUrl: null,
            owner: creator.user,
            admins: [],
            followerCount: 0,
            viewerFollowing: false,
            verified: false,
            kind: "creator",
            creatorId: creator.userId,
          },
          ...s.channels,
        ];
        s.updates[id] = [];
      }
      return id;
    });
  }

  if (!path.startsWith("/channels")) return null;
  const s = db(me, people);
  let m: RegExpMatchArray | null;

  if (method === "get" && path === "/channels") {
    const filter = params.filter === "following" ? "following" : "discover";
    const list =
      filter === "following"
        ? s.channels.filter((c) => c.viewerFollowing)
        : // Discover: not yet followed first, so there is always something new.
          [...s.channels.filter((c) => !c.viewerFollowing), ...s.channels.filter((c) => c.viewerFollowing)];
    return { status: 200, data: { channels: list.map((c) => withViewer(c, me)), nextCursor: null } };
  }

  if (method === "get" && path === "/channels/feed") {
    const followed = new Set(s.channels.filter((c) => c.viewerFollowing).map((c) => c.id));
    const updates = Object.entries(s.updates)
      .filter(([id]) => followed.has(id))
      .flatMap(([, list]) => list)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(withChannel);
    return { status: 200, data: { updates, nextCursor: null } };
  }

  if (method === "post" && path === "/channels") {
    const input = (body ?? {}) as Partial<BroadcastChannel>;
    if (!input.name?.trim()) {
      return { status: 422, data: { error: { code: "invalid", message: "Give your channel a name." } } };
    }
    const created: BroadcastChannel = {
      id: nextId("ch"),
      name: input.name.trim(),
      handle: input.handle?.trim() || input.name.replace(/[^A-Za-z0-9]/g, ""),
      description: input.description?.trim() ?? "",
      color: input.color ?? "#EC5800",
      avatarUrl: null,
      coverUrl: null,
      owner: me,
      admins: [],
      followerCount: 1,
      viewerFollowing: true,
      verified: false,
      kind: input.kind ?? "leader",
      creatorId: null,
    };
    s.channels = [created, ...s.channels];
    s.updates[created.id] = [];
    return { status: 201, data: { channel: withViewer(created, me) } };
  }

  if ((m = path.match(/^\/channels\/([^/]+)\/follow$/))) {
    const id = m[1];
    const on = method === "post";
    s.channels = s.channels.map((c) =>
      c.id === id && c.viewerFollowing !== on
        ? { ...c, viewerFollowing: on, followerCount: Math.max(0, c.followerCount + (on ? 1 : -1)) }
        : c,
    );
    setCreatorFollowing(id, on);
    return { status: 204 };
  }

  if ((m = path.match(/^\/channels\/([^/]+)\/updates\/([^/]+)\/reactions$/))) {
    const [, channelId, updateId] = m;
    const next = method === "post" ? ((body as { type?: ReactionType })?.type ?? null) : null;
    s.updates[channelId] = (s.updates[channelId] ?? []).map((u) => {
      if (u.id !== updateId || u.viewerReaction === next) return u;
      const counts = { ...u.reactions };
      if (u.viewerReaction) counts[u.viewerReaction] = Math.max(0, (counts[u.viewerReaction] ?? 0) - 1);
      if (next) counts[next] = (counts[next] ?? 0) + 1;
      return { ...u, reactions: counts, viewerReaction: next };
    });
    return { status: 204 };
  }

  if ((m = path.match(/^\/channels\/([^/]+)\/updates\/([^/]+)\/comments$/))) {
    const [, channelId, updateId] = m;
    if (method === "get") {
      return { status: 200, data: { comments: s.comments[updateId] ?? [], nextCursor: null } };
    }
    if (method === "post") {
      const text = String((body as { body?: string })?.body ?? "").trim();
      if (!text) return { status: 422, data: { error: { code: "invalid", message: "Write something first." } } };
      const comment: ChannelComment = {
        id: nextId("cm"),
        updateId,
        author: me,
        body: text,
        createdAt: new Date().toISOString(),
      };
      (s.comments[updateId] ??= []).push(comment);
      s.updates[channelId] = (s.updates[channelId] ?? []).map((u) =>
        u.id === updateId ? { ...u, commentCount: u.commentCount + 1 } : u,
      );
      return { status: 201, data: { comment } };
    }
  }

  if ((m = path.match(/^\/channels\/([^/]+)\/updates$/))) {
    const id = m[1];
    const channel = s.channels.find((c) => c.id === id);
    if (!channel) return notFound("That channel does not exist.");
    if (method === "get") {
      return { status: 200, data: { updates: (s.updates[id] ?? []).map(withChannel), nextCursor: null } };
    }
    if (method === "post") {
      if (!viewerCanPost(channel, me)) {
        return { status: 403, data: { error: { code: "forbidden", message: "Only the channel's team can post here." } } };
      }
      const input = (body ?? {}) as { body?: string; media?: Omit<ApiMedia, "status">[] };
      const update: ChannelUpdate = {
        id: nextId("upd"),
        channelId: id,
        author: me,
        body: input.body?.trim() ?? "",
        media: (input.media ?? []).map((x) => ({ ...x, status: "ready" as const })),
        createdAt: new Date().toISOString(),
        reactions: {},
        commentCount: 0,
        viewerReaction: null,
      };
      s.updates[id] = [update, ...(s.updates[id] ?? [])];
      return { status: 201, data: { update: withChannel(update) } };
    }
  }

  if (method === "get" && (m = path.match(/^\/channels\/([^/]+)$/))) {
    const channel = s.channels.find((c) => c.id === m![1]);
    return channel ? { status: 200, data: { channel: withViewer(channel, me) } } : notFound("That channel does not exist.");
  }

  return null;
}
