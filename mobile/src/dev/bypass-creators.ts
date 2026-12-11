import type { ApiAuthor, ApiMedia, ApiPost, ApiProfile, PostFormat } from "@/api/types";
import type { Craft, CreatorLink, CreatorProfile, Spotlight } from "@/api/creators";

type Reply = { status: number; data?: unknown };

/**
 * Sample creators for the development bypass (see dev/bypass.ts), plus the
 * showcase posts that demo the creative formats (track, gallery, premiere,
 * lyric). Those posts are served from here — GET /posts/:id for `show-*` ids,
 * GET /creators/showcase, and GET /posts/author/:handle for the creators
 * defined in this file — so bypass.ts stays untouched.
 *
 * `bypass-channels.ts` imports the people from here and registers
 * `setCreatorChannelHook` so applying as a creator also opens a channel.
 */

const unsplash = (id: string, w = 900, h = 900) =>
  `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&auto=format&q=70`;

export const IMG = {
  concert: "1501386761578-eac5c94b800a",
  people: "1511632765486-a01980e01a18",
  friends: "1529156069898-49953e39b3ac",
  night: "1519681393784-d120267933ba",
  valley: "1469474968028-56623f02e42e",
  crowd: "1529070538774-1843cb3265df",
  table: "1517486808906-6ca8b3f04846",
  study: "1523240795612-9a054b0db644",
  hands: "1490730141103-6cac27aaab94",
  bible: "1504052434569-70ad5836ab65",
  chapel: "1438232992991-995b7058bbb3",
  family: "1476234251651-f353703a034d",
  street: "1544027993-37dbfe43562a",
  sunrise: "1491438590914-bc09fcaaf77a",
  peak: "1500530855697-b586d89ba3ee",
  worship: "1507692049790-de58290a4334",
  youth: "1484712401471-05c7215830eb",
} as const;

export function img(key: keyof typeof IMG, w = 900, h = 900) {
  return unsplash(IMG[key], w, h);
}

const person = (
  id: string,
  handle: string,
  displayName: string,
  avatarColor: string,
  bio: string,
  avatar?: keyof typeof IMG,
): ApiAuthor => ({
  id,
  handle,
  displayName,
  bio,
  avatarUrl: avatar ? unsplash(IMG[avatar], 200, 200) : null,
  avatarColor,
});

/** People who exist only in the creators/channels mocks. */
export const creatorPeople = {
  nana: person("u-nana", "NanaAdjei", "Nana Adjei", "#EC5800", "Songs for slow mornings and loud questions."),
  frame: person("u-frame", "FrameHouse", "Frame House", "#2B2B6B", "A film collective in Accra. Short films about ordinary courage.", "crowd"),
  efua: person("u-efua", "EfuaWrites", "Efua Boateng", "#7A2E4A", "Poems about phones, parents and the small hours."),
  tobi: person("u-tobi", "TobiDraws", "Tobi Adeyemi", "#1F3B2D", "Ink, paint, and whatever's lying around."),
  lena: person("u-lena", "LenaMakes", "Lena Osei", "#BCE7E1", "Posters and photographs for things worth noticing."),
  table: person("u-table", "TableTalkParents", "Table Talk Parents", "#D9485F", "One honest conversation at dinner, every week.", "family"),
  grace: person("u-grace", "GraceCity", "Grace City", "#C2690A", "A church that meets in a school hall and a lot of kitchens.", "chapel"),
};

const ALL_EXTRA = Object.values(creatorPeople);

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

/* ----------------------------------------------------------- showcase ---- */

const photo = (key: keyof typeof IMG, w: number, h: number, alt = ""): ApiMedia => ({
  kind: "photo",
  url: img(key, w, h),
  posterUrl: null,
  width: w,
  height: h,
  durationMs: null,
  status: "ready",
  alt,
});

const track = (
  title: string,
  artist: string,
  url: string,
  durationMs: number,
  art: keyof typeof IMG,
): ApiMedia => ({
  kind: "audio",
  url,
  posterUrl: null,
  width: null,
  height: null,
  durationMs,
  status: "ready",
  alt: `${title} by ${artist}`,
  title,
  artist,
  artworkUrl: img(art, 600, 600),
});

const video = (poster: keyof typeof IMG, url: string, durationMs: number): ApiMedia => ({
  kind: "video",
  url,
  posterUrl: img(poster, 900, 1200),
  width: 900,
  height: 1200,
  durationMs,
  status: "ready",
  alt: "",
});

function showcase(
  id: string,
  author: ApiAuthor,
  format: PostFormat,
  body: string,
  media: ApiMedia[],
  extra: Partial<ApiPost> = {},
): ApiPost {
  return {
    id: `show-${id}`,
    author,
    isAnonymous: false,
    kind: "thought",
    body,
    topic: "Creative",
    scripture: null,
    media,
    poll: null,
    parentId: null,
    rootId: null,
    replyAudience: "everyone",
    counts: { likes: 40 + id.length * 17, replies: 3 + id.length, reposts: 0 },
    reactions: { with_you: 6, helped: 2, needed: 9 },
    createdAt: ago(60 * (2 + id.length)),
    viewer: { liked: false, saved: false, isAuthor: false, votedOptionId: null, reaction: null },
    format,
    ...extra,
  };
}

const { nana, frame, efua, tobi, lena } = creatorPeople;

let esiRef: ApiAuthor | null = null;

/** Built lazily so Esi (from the shared people list) can be included. */
let showcasePosts: ApiPost[] | null = null;

function posts(people: ApiAuthor[]): ApiPost[] {
  if (showcasePosts) return showcasePosts;
  esiRef = people.find((p) => p.id === "u-esi") ?? null;
  const list: ApiPost[] = [
    showcase(
      "slow-morning",
      nana,
      "track",
      "Slow Morning — wrote this the week I deleted three apps",
      [
        track(
          "Slow Morning",
          "Nana Adjei",
          "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
          372_000,
          "sunrise",
        ),
      ],
    ),
    showcase(
      "the-quiet",
      frame,
      "premiere",
      "The Quiet — a 9-minute short about a boy who stops filming everything",
      [video("night", "", 540_000)],
      { premiereAt: hoursFromNow(2) },
    ),
    showcase(
      "small-hours",
      efua,
      "lyric",
      "Small Hours\n\nThe phone glows like a second moon.\nI ask it who I am.\nIt answers with a thousand faces,\nnone of them mine.\n\nSo I put it face down\nand let the dark be dark,\nand somewhere in the quiet\nI hear my name.",
      [],
    ),
    showcase(
      "ink-week",
      tobi,
      "gallery",
      "Ink week: four drawings of people waiting",
      [
        photo("people", 900, 1100, "Ink drawing of people at a bus stop"),
        photo("street", 900, 1100, "Ink drawing of a street"),
        photo("hands", 900, 1100, "Ink drawing of folded hands"),
        photo("youth", 900, 1100, "Ink drawing of teenagers on steps"),
      ],
    ),
    showcase(
      "kitchen-light",
      nana,
      "track",
      "Kitchen Light (voice memo demo)",
      [track("Kitchen Light", "Nana Adjei", "", 154_000, "table")],
    ),
    showcase(
      "notice-posters",
      lena,
      "gallery",
      "Posters for noticing: what is this ad really selling?",
      [
        photo("crowd", 900, 1200, "Poster: who made this?"),
        photo("study", 900, 1200, "Poster: what do they want me to believe?"),
        photo("valley", 900, 1200, "Poster: would I say it out loud?"),
      ],
    ),
    showcase(
      "first-light",
      frame,
      "premiere",
      "First Light — behind the scenes of our street screening",
      [
        video(
          "worship",
          "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
          15_000,
        ),
      ],
      { premiereAt: ago(60 * 26) },
    ),
    showcase(
      "group-chat",
      efua,
      "lyric",
      "Group Chat Psalm\n\nForty messages and none of them asked\nhow I actually was.\n\nSo here is my answer, unasked:\ntired, held, still here.",
      [],
    ),
  ];
  if (esiRef) {
    list.push(
      showcase(
        "classroom-light",
        esiRef,
        "gallery",
        "Classroom light, 7:40am",
        [photo("study", 900, 900), photo("bible", 900, 900), photo("sunrise", 900, 900)],
      ),
    );
  }
  showcasePosts = list;
  return list;
}

/* ----------------------------------------------------------- creators ---- */

type Seed = {
  user: ApiAuthor;
  crafts: Craft[];
  tagline: string;
  links: CreatorLink[];
  channelId: string;
  verified: boolean;
  spotlight?: boolean;
  isNew?: boolean;
  followerCount: number;
  viewerFollowing?: boolean;
};

let creators: CreatorProfile[] | null = null;

function featured(userId: string, people: ApiAuthor[]) {
  return posts(people)
    .filter((p) => p.author?.id === userId)
    .flatMap((p) => {
      const m = p.media[0];
      if (m) return [{ ...m, postId: p.id, format: p.format ?? null }];
      // A lyric has no media; feature it as a text "work" via its first line.
      return [
        {
          kind: "photo" as const,
          url: "",
          posterUrl: null,
          width: null,
          height: null,
          durationMs: null,
          status: "ready" as const,
          alt: p.body.split("\n")[0] ?? "",
          title: p.body.split("\n")[0] ?? "",
          postId: p.id,
          format: p.format ?? null,
        },
      ];
    });
}

function seed(people: ApiAuthor[]): CreatorProfile[] {
  if (creators) return creators;
  const esi = people.find((p) => p.id === "u-esi");
  const seeds: Seed[] = [
    {
      user: nana,
      crafts: ["music"],
      tagline: "Songs for slow mornings and loud questions",
      links: [
        { label: "Bandcamp", url: "https://bandcamp.com" },
        { label: "YouTube", url: "https://youtube.com" },
      ],
      channelId: "ch-nana",
      verified: true,
      spotlight: true,
      followerCount: 12_840,
      viewerFollowing: true,
    },
    {
      user: frame,
      crafts: ["film"],
      tagline: "Short films about ordinary courage",
      links: [{ label: "Vimeo", url: "https://vimeo.com" }],
      channelId: "ch-frame",
      verified: true,
      followerCount: 8_310,
    },
    {
      user: tobi,
      crafts: ["art"],
      tagline: "Ink drawings of people waiting for something",
      links: [{ label: "Instagram", url: "https://instagram.com" }],
      channelId: "ch-tobi",
      verified: false,
      isNew: true,
      followerCount: 96,
    },
    {
      user: efua,
      crafts: ["writing"],
      tagline: "Poems about phones, parents and the small hours",
      links: [{ label: "Newsletter", url: "https://substack.com" }],
      channelId: "ch-efua",
      verified: true,
      followerCount: 5_402,
    },
    {
      user: lena,
      crafts: ["design", "photography"],
      tagline: "Posters that ask what an ad is really selling",
      links: [{ label: "Portfolio", url: "https://behance.net" }],
      channelId: "ch-lena",
      verified: false,
      isNew: true,
      followerCount: 41,
    },
  ];
  if (esi) {
    seeds.push({
      user: esi,
      crafts: ["photography"],
      tagline: "Classroom light, before the kids arrive",
      links: [],
      channelId: "ch-esi",
      verified: false,
      isNew: true,
      followerCount: 128,
    });
  }
  creators = seeds.map((s) => ({
    userId: s.user.id,
    user: s.user,
    crafts: s.crafts,
    tagline: s.tagline,
    links: s.links,
    featuredMedia: featured(s.user.id, people),
    channelId: s.channelId,
    verified: s.verified,
    spotlight: s.spotlight,
    isNew: s.isNew,
    followerCount: s.followerCount,
    viewerFollowing: Boolean(s.viewerFollowing),
  }));
  return creators;
}

/** For the channels mock: whether the viewer follows a creator's channel. */
export function setCreatorFollowing(channelId: string, on: boolean) {
  if (!creators) return;
  creators = creators.map((c) =>
    c.channelId === channelId && c.viewerFollowing !== on
      ? {
          ...c,
          viewerFollowing: on,
          followerCount: Math.max(0, (c.followerCount ?? 0) + (on ? 1 : -1)),
        }
      : c,
  );
}

type ChannelHook = (creator: CreatorProfile) => string;
let channelHook: ChannelHook | null = null;
/** bypass-channels registers this so applying also opens a channel. */
export function setCreatorChannelHook(hook: ChannelHook) {
  channelHook = hook;
}

function weekLabel() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `Week of ${d.toLocaleDateString(undefined, { day: "numeric", month: "long" })}`;
}

function profileFor(user: ApiAuthor, people: ApiAuthor[]): ApiProfile {
  const creator = seed(people).find((c) => c.userId === user.id);
  return {
    ...user,
    counts: {
      followers: creator?.followerCount ?? 320,
      following: 88,
      posts: posts(people).filter((p) => p.author?.id === user.id).length,
    },
    viewer: { isMe: false, isFollowing: false, followsYou: false, isBlocked: false },
  };
}

const notFound = (message: string): Reply => ({
  status: 404,
  data: { error: { code: "not_found", message } },
});

/* -------------------------------------------------------------- routes ---- */

/** Sample data for the creators endpoints (dev bypass only). */
export function creatorsRoute(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  let m: RegExpMatchArray | null;
  const all = () => seed(people);

  if (method === "get" && path === "/creators/spotlight") {
    const pick = all().find((c) => c.spotlight) ?? all()[0];
    const spotlight: Spotlight | null = pick
      ? {
          creator: pick,
          week: weekLabel(),
          headline: "Songs that make you put the phone down",
          blurb:
            "Nana writes in her kitchen before work. Her new track is about the week she deleted three apps and heard herself think again.",
          work: pick.featuredMedia[0] ?? null,
        }
      : null;
    return { status: 200, data: { spotlight } };
  }

  if (method === "get" && path === "/creators") {
    const craft = typeof params.craft === "string" ? (params.craft as Craft) : null;
    const list = craft ? all().filter((c) => c.crafts.includes(craft)) : all();
    return { status: 200, data: { creators: list, nextCursor: null } };
  }

  if (method === "get" && path === "/creators/showcase") {
    const craft = typeof params.craft === "string" ? (params.craft as Craft) : null;
    const ids = new Set(
      (craft ? all().filter((c) => c.crafts.includes(craft)) : all()).map((c) => c.userId),
    );
    return {
      status: 200,
      data: { posts: posts(people).filter((p) => p.author && ids.has(p.author.id)), nextCursor: null },
    };
  }

  if (method === "post" && path === "/creators/apply") {
    const input = (body ?? {}) as { crafts?: Craft[]; tagline?: string; links?: CreatorLink[] };
    if (!input.crafts?.length) {
      return {
        status: 422,
        data: { error: { code: "invalid", message: "Pick at least one craft." } },
      };
    }
    const existing = all().find((c) => c.userId === me.id);
    if (existing) return { status: 200, data: { creator: existing } };
    const created: CreatorProfile = {
      userId: me.id,
      user: { ...me },
      crafts: input.crafts,
      tagline: input.tagline?.trim() || "Making things worth noticing",
      links: input.links ?? [],
      featuredMedia: [],
      channelId: "",
      verified: false,
      isNew: true,
      followerCount: 0,
      viewerFollowing: false,
    };
    created.channelId = channelHook ? channelHook(created) : `ch-${me.id}`;
    creators = [...all(), created];
    return { status: 201, data: { creator: created } };
  }

  if (method === "get" && (m = path.match(/^\/users\/([^/]+)\/creator$/))) {
    const handle = decodeURIComponent(m[1]).toLowerCase();
    const found = all().find((c) => c.user.handle.toLowerCase() === handle);
    return found ? { status: 200, data: { creator: found } } : notFound("Not a creator.");
  }

  // Showcase posts, which bypass.ts does not know about.
  if (method === "get" && (m = path.match(/^\/posts\/(show-[^/]+)$/))) {
    const found = posts(people).find((p) => p.id === m![1]);
    return found ? { status: 200, data: { post: found } } : notFound("That post does not exist.");
  }

  // Profiles and posts for the people only this file defines.
  if (method === "get" && (m = path.match(/^\/users\/by-id\/([^/]+)$/))) {
    const user = ALL_EXTRA.find((u) => u.id === m![1]);
    return user ? { status: 200, data: { profile: profileFor(user, people) } } : null;
  }
  if (method === "get" && (m = path.match(/^\/users\/([^/]+)$/))) {
    const handle = decodeURIComponent(m[1]).toLowerCase();
    const user = ALL_EXTRA.find((u) => u.handle.toLowerCase() === handle);
    return user ? { status: 200, data: { profile: profileFor(user, people) } } : null;
  }
  if (method === "get" && (m = path.match(/^\/posts\/author\/([^/]+)$/))) {
    const handle = decodeURIComponent(m[1]).toLowerCase();
    const user = ALL_EXTRA.find((u) => u.handle.toLowerCase() === handle);
    if (!user) return null;
    return {
      status: 200,
      data: { posts: posts(people).filter((p) => p.author?.id === user.id), nextCursor: null },
    };
  }

  return null;
}
