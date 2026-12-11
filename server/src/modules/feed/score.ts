/**
 * The ranking model. Pure functions only — no database — so every number here
 * can be unit-tested and tuned without standing anything up.
 *
 * What the feed optimises for is relevance, discovery, variety, conversation
 * quality and safety — NOT time spent or virality. The pipeline:
 *
 *   1. Eligibility: only safe, live, permitted posts enter (build.ts).
 *   2. Candidates from several sources, popularity among them (build.ts).
 *   3. A score that is an explicit weighted blend of six 0–1 factors (here):
 *        S = 0.25·Interest + 0.20·Community + 0.20·Quality
 *          + 0.15·Recency  + 0.10·Conversation + 0.10·Discovery
 *      Popularity (heat) is used to FIND candidates, never to rank them, so a
 *      post going viral cannot outrank one that matters to this person.
 *   4. A re-ranker that sets the feed's mix and keeps it varied (rerank.ts).
 *
 * The weights are starting points, not proven values. Every served item is
 * logged with its source and slot, and every signal with its type, so they
 * can be tuned against the health metrics (metrics.ts) rather than engagement
 * alone.
 */

export const HOUR = 3600_000;
export const DAY = 24 * HOUR;

/* --------------------------------------------------------------- decay ---- */

export type Decaying = { w: number; t: Date };

/** Half-life of an interest. Two weeks: a phase lasts, a single tap fades. */
export const TASTE_HALF_LIFE = 14 * DAY;
/** Half-life of trending momentum. */
export const HEAT_HALF_LIFE = 6 * HOUR;

export function decay(value: number, since: Date | number, now: number, halfLife: number) {
  const elapsed = Math.max(0, now - (typeof since === "number" ? since : since.getTime()));
  return value * Math.pow(2, -elapsed / halfLife);
}

/** Folds a new signal into a decaying weight. */
export function bump(current: Decaying | undefined, delta: number, now: number): Decaying {
  const base = current ? decay(current.w, current.t, now, TASTE_HALF_LIFE) : 0;
  // Bounded so one obsessive afternoon cannot pin a topic forever.
  const w = Math.max(-20, Math.min(40, base + delta));
  return { w, t: new Date(now) };
}

export function readWeight(current: Decaying | undefined, now: number) {
  return current ? decay(current.w, current.t, now, TASTE_HALF_LIFE) : 0;
}

/** Squashes an unbounded affinity into (-1, 1). 3 is "clearly into it". */
export function squash(w: number) {
  return Math.tanh(w / 3);
}

/* ------------------------------------------------------------- signals ---- */

/**
 * How much each signal says about what someone values. Effort and intent are
 * the yardstick, and engagement is never read as agreement:
 *
 *  - save, a thoughtful reply, "more like this": strong. Someone chose to keep
 *    it or put real words into it.
 *  - share: value, not endorsement — people share to disagree too.
 *  - like, reaction, vote: weak, one tap.
 *  - open: barely anything; curiosity, not enjoyment.
 *  - "see less": the explicit negative.
 *  - report: a SAFETY signal, not a taste. It is routed to moderation and only
 *    steers away from that author (see SIGNAL_SPLIT), never from the topic —
 *    reporting a hateful post about identity must not hide identity from you.
 */
export const SIGNAL_WEIGHT = {
  open: 0.2,
  like: 0.5,
  unlike: -0.5,
  save: 2,
  unsave: -2,
  share: 1.5,
  reply: 1.5,
  react: 0.8,
  vote: 0.4,
  profile_tap: 0.3,
  follow: 3,
  see_more: 3,
  see_less: -3,
  report: -4,
} as const;

/** A reply worth this much more when it is a real contribution (see isMeaningful). */
export const MEANINGFUL_REPLY_BONUS = 1;

type Split = { topic: number; author: number; kind: number };
/** How a signal's weight divides across topic, author and post kind. */
export const SIGNAL_SPLIT: Split = { topic: 1, author: 0.8, kind: 0.3 };
const SPLIT_BY_TYPE: Partial<Record<keyof typeof SIGNAL_WEIGHT, Split>> = {
  report: { topic: 0, author: 1, kind: 0 },
  follow: { topic: 0, author: 1, kind: 0 },
  profile_tap: { topic: 0, author: 1, kind: 0 },
};
export function splitFor(type: string): Split {
  return SPLIT_BY_TYPE[type as keyof typeof SIGNAL_WEIGHT] ?? SIGNAL_SPLIT;
}

/**
 * Signals that are the person telling us what they want, as opposed to us
 * inferring it. For under-18s only these shape the feed: the app does not
 * build behavioural profiles of minors.
 */
export const EXPLICIT_SIGNALS = new Set(["see_more", "see_less", "follow", "report"]);

/** A reply that adds something: a couple of sentences, not "amen" or "this". */
export function isMeaningful(body: string) {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return words >= 12 || body.trim().length >= 80;
}

/**
 * How long a person should need to take a post in, so dwell can be judged
 * against it. Reading speed for text (~240 wpm), the clip length for video
 * and voice, and a short floor for images.
 */
export function expectedDwellMs(post: { body?: string | null; media?: { kind: string; durationMs?: number | null }[] }) {
  const words = (post.body ?? "").trim().split(/\s+/).filter(Boolean).length;
  let ms = 1200 + words * 250;
  for (const m of post.media ?? []) {
    if ((m.kind === "video" || m.kind === "voice") && m.durationMs) ms = Math.max(ms, m.durationMs);
    else ms += 1500;
  }
  return Math.min(Math.max(ms, 2000), 60_000);
}

/**
 * Taste delta from time spent, judged against how long the post takes to
 * read. Reading it through is a moderate signal; a skip is mildly negative.
 * Capped at twice the expected time so a phone left on the table does not
 * read as devotion.
 */
export function dwellDelta(dwellMs: number, expectedMs: number) {
  if (dwellMs <= 0) return 0;
  const ratio = dwellMs / expectedMs;
  if (ratio < 0.25) return -0.15;
  return Math.min(ratio, 2) * 0.3;
}

/** A dwell long enough to count as a real view in the post's stats. */
export function isRealView(dwellMs: number, expectedMs: number) {
  return dwellMs >= Math.min(2000, expectedMs * 0.5);
}

/* ------------------------------------------------------- post quality ---- */

export type PostStats = {
  impressions: number;
  viewers: number;
  dwellMs: number;
  opens: number;
  saves: number;
  shares: number;
  reactions: number;
  seeMore: number;
  seeLess: number;
  reports: number;
  /** Replies that pass isMeaningful. */
  meaningfulReplies?: number;
  /** Distinct people who replied. */
  participants?: number;
  heat: number;
  heatAt: Date;
};

type Evidence = { likes: number; replies: number; stats: PostStats };

/** The value a post delivers per viewer before anyone has seen it. */
const PRIOR_RATE = 0.05;
/** How many viewers' worth of evidence the prior is worth. */
const PRIOR_STRENGTH = 40;

/**
 * Conversation health, 0 and up. Counts thoughtful replies, scaled by how
 * many different people are talking: forty replies between two accounts is an
 * argument, not a conversation. Raw reply counts are deliberately NOT used —
 * they reward provocation.
 */
export function conversation(p: Evidence) {
  const meaningful = p.stats.meaningfulReplies ?? 0;
  if (meaningful === 0) return 0;
  const participants = Math.max(1, p.stats.participants ?? 1);
  const spread = Math.min(1, participants / Math.max(1, p.replies) + 0.2);
  // Two or fewer voices is a back-and-forth, whatever its length.
  const plural = participants <= 2 ? 0.5 : 1;
  return meaningful * spread * plural;
}

/** What a post has given its readers: kept, shared, asked for, talked about. */
export function valueMass(p: Evidence) {
  const s = p.stats;
  return 2 * s.saves + 2 * s.seeMore + 1 * s.shares + 0.5 * p.likes + 0.6 * s.reactions + 0.1 * s.opens + 1.5 * conversation(p);
}

/** Hides and reports count against it heavily; they are the "this harmed" signal. */
function harmMass(p: Evidence) {
  return 3 * p.stats.seeLess + 10 * p.stats.reports;
}

/**
 * Smoothed value rate as a multiple of the prior: 1 is a typical post, 2 is
 * twice as valuable. Bayesian smoothing stops a post with one view and one
 * save from outranking one with a thousand views and two hundred saves.
 */
export function quality(p: Evidence) {
  const viewers = Math.max(p.stats.viewers, p.stats.impressions * 0.5);
  const rate = (valueMass(p) - harmMass(p) + PRIOR_RATE * PRIOR_STRENGTH) / (viewers + PRIOR_STRENGTH);
  return Math.max(0.05, rate / PRIOR_RATE);
}

/**
 * A draw from the post's value-rate posterior (Thompson sampling). New posts
 * are ranked with this instead of the mean, so each gets a fair first
 * audience and earns its own evidence — without a hard-coded "new post boost"
 * that could be farmed.
 */
export function sampleQuality(p: Evidence, rand: () => number = Math.random) {
  const viewers = Math.max(p.stats.viewers, p.stats.impressions * 0.5, 0);
  const successes = Math.max(0, valueMass(p) - harmMass(p));
  const a = PRIOR_RATE * PRIOR_STRENGTH * 0.25 + successes;
  const b = (1 - PRIOR_RATE) * PRIOR_STRENGTH * 0.25 + Math.max(0, viewers - successes);
  return Math.max(0.05, sampleBeta(a, b, rand) / PRIOR_RATE);
}

/** Marsaglia–Tsang gamma sampler; Beta(a,b) = X/(X+Y). */
function sampleGamma(shape: number, rand: () => number): number {
  if (shape < 1) return sampleGamma(shape + 1, rand) * Math.pow(rand(), 1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      // Box–Muller normal.
      x = Math.sqrt(-2 * Math.log(rand() || 1e-12)) * Math.cos(2 * Math.PI * rand());
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rand();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(u || 1e-12) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function sampleBeta(a: number, b: number, rand: () => number = Math.random) {
  const x = sampleGamma(a, rand);
  const y = sampleGamma(b, rand);
  return x / (x + y);
}

/* ------------------------------------------------------------- scoring ---- */

export const SOURCES = ["following", "interest", "network", "similar", "editorial", "trending", "fresh"] as const;
export type Source = (typeof SOURCES)[number];

export type Features = {
  /** Learned viewer → topic affinity, squashed to (-1, 1). */
  topic: number;
  /** Learned viewer → author affinity, squashed. */
  author: number;
  /** Learned viewer → post kind affinity, squashed. */
  kind: number;
  /** The viewer picked this topic themselves (onboarding or settings). */
  explicitTopic: boolean;
  follows: boolean;
  /** People the viewer follows who valued it, scaled 0–1 within the build. */
  networkLikes: number;
  /** Co-engagement strength, scaled 0–1 within the build. */
  similar: number;
  /** quality() or a Thompson draw of it. */
  quality: number;
  /** conversation() for this post. */
  conversation: number;
  ageMs: number;
  /** Chosen by the editorial team. */
  editorial: boolean;
  /** Viewer has seen it before without engaging. */
  seen: boolean;
  /** Author standing is "warned" or "limited". */
  limited: boolean;
};

/** The design weights. They sum to 1. */
export const WEIGHTS = {
  interest: 0.25,
  community: 0.2,
  quality: 0.2,
  recency: 0.15,
  conversation: 0.1,
  discovery: 0.1,
} as const;

/** Posts lose half their recency every 18 hours. */
export const FRESHNESS_HALF_LIFE = 18 * HOUR;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** The six factors, each 0–1. Exposed for tests, metrics and "why am I seeing this". */
export function factors(f: Features) {
  // Topic match is the interest; a liked author or post kind adds to it.
  const learned = f.topic + 0.3 * Math.max(0, f.author) + 0.15 * Math.max(0, f.kind);
  const interest = clamp01(Math.max(learned, f.explicitTopic ? 0.7 : 0, f.similar * 0.8));
  const community = clamp01(f.follows ? 1 : f.networkLikes * 0.7 + (f.editorial ? 0.3 : 0));
  const quality = f.quality / (f.quality + 1);
  const recency = Math.pow(2, -f.ageMs / FRESHNESS_HALF_LIFE);
  const conversation = f.conversation / (f.conversation + 3);
  // Unfamiliar ground worth showing: the less this person already engages
  // with the topic, the more a well-made post on it counts as discovery.
  const familiarity = Math.min(1, Math.abs(f.topic) + (f.explicitTopic ? 1 : 0));
  const discovery = clamp01((1 - familiarity) * quality * 1.5 + (f.editorial ? 0.3 : 0));
  return { interest, community, quality, recency, conversation, discovery };
}

export function score(f: Features, w = WEIGHTS) {
  const x = factors(f);
  let s =
    w.interest * x.interest +
    w.community * x.community +
    w.quality * x.quality +
    w.recency * x.recency +
    w.conversation * x.conversation +
    w.discovery * x.discovery;
  // Penalties scale the whole score rather than adding to it, so nothing a
  // post scores elsewhere can buy its way past them.
  const dislike = Math.min(0, 0.6 * f.topic + 0.4 * f.author);
  s *= 1 + dislike; // a strongly disliked topic/author approaches zero
  if (f.seen) s *= 0.4;
  if (f.limited) s *= 0.5;
  return s;
}

/**
 * The line shown under a post explaining why it is there. Transparency is the
 * cheapest trust there is, and it makes "see less" feedback more precise.
 */
export function reasonFor(
  source: Source,
  f: Features,
  ctx: { authorName?: string | null; topic?: string | null; networkCount?: number },
): string | null {
  if (f.follows && ctx.authorName) return `You follow ${ctx.authorName}`;
  if (source === "editorial") return "Picked by the SpeakUp team";
  const people = ctx.networkCount ?? 0;
  if (source === "network" || people > 0) {
    return people > 1 ? `${people} people you follow valued this` : "Valued by someone you follow";
  }
  if (f.explicitTopic && ctx.topic) return `You chose ${ctx.topic}`;
  if (source === "similar") return "Similar to posts you saved or liked";
  if (source === "interest" && ctx.topic) return `Because you read about ${ctx.topic}`;
  if (source === "fresh") return "A new voice";
  if (ctx.topic) return `Something new: ${ctx.topic}`;
  return "Something new for you";
}
