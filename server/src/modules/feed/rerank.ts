/**
 * The feed's mix and variety. Pure, like score.ts.
 *
 * Personalisation left alone narrows: five posts about social media and the
 * feed concludes that is all you want. The re-ranker walks the scored list in
 * blocks of ten and fills each block to a target mix:
 *
 *   interest   ~50%  what this person has shown they care about
 *   community  ~20%  people they follow, and what those people valued
 *   discovery  ~20%  new topics, new voices, things outside their usual
 *   editorial  ~10%  picks by the SpeakUp team
 *
 * Minimums are met by the best items of each kind, not the last; maximums
 * stop any kind taking over. On top of that, no author twice in a row, at most
 * two per ten, and penalties for repeating a topic or post kind back to back.
 * When a kind has nothing to offer, the others fill in — the targets are
 * aims, not padding.
 */

export const BUCKETS = ["interest", "community", "discovery", "editorial"] as const;
export type Bucket = (typeof BUCKETS)[number];

export type Ranked = {
  id: string;
  authorId: string;
  topic: string | null;
  kind: string;
  source: string;
  bucket: Bucket;
  score: number;
};

export type Mix = Record<Bucket, { min: number; max: number }>;

export const DEFAULT_MIX: Mix = {
  interest: { min: 0, max: 7 },
  community: { min: 2, max: 5 },
  discovery: { min: 2, max: 3 },
  editorial: { min: 1, max: 2 },
};

/** New members: nothing learned yet, so lean on editorial and discovery. */
export const COLD_START_MIX: Mix = {
  interest: { min: 0, max: 5 },
  community: { min: 0, max: 4 },
  discovery: { min: 3, max: 5 },
  editorial: { min: 3, max: 5 },
};

export type RerankOptions = {
  mix: Mix;
  authorWindow: number;
  authorCap: number;
  topicWindow: number;
  topicPenalty: number;
  kindRun: number;
  kindPenalty: number;
};

export const DEFAULT_RERANK: RerankOptions = {
  mix: DEFAULT_MIX,
  authorWindow: 10,
  authorCap: 2,
  topicWindow: 4,
  topicPenalty: 0.18,
  kindRun: 3,
  kindPenalty: 0.12,
};

export function rerank<T extends Ranked>(items: T[], opts: Partial<RerankOptions> & { limit?: number } = {}): T[] {
  const o = { ...DEFAULT_RERANK, ...opts };
  const pool = [...items].sort((a, b) => b.score - a.score);
  const out: T[] = [];
  const top = pool[0]?.score || 1;
  // Greedy and in order, so stopping early gives the same first `limit` items.
  const limit = opts.limit ?? Infinity;

  while (pool.length && out.length < limit) {
    // Everything about the picks so far is worked out once per slot, not once
    // per candidate: with a few hundred candidates the per-candidate slicing
    // and filtering was most of the cost of building a feed.
    const block = out.slice(out.length - (out.length % 10));
    const slotsLeft = 10 - block.length;
    const blockCount = new Map<Bucket, number>();
    for (const i of block) blockCount.set(i.bucket, (blockCount.get(i.bucket) ?? 0) + 1);
    const inBlock = (b: Bucket) => blockCount.get(b) ?? 0;
    const inPool = new Set<Bucket>();
    for (const i of pool) inPool.add(i.bucket);
    const need = Object.fromEntries(
      BUCKETS.map((b) => [b, inPool.has(b) ? Math.max(0, o.mix[b].min - inBlock(b)) : 0]),
    ) as Record<Bucket, number>;
    const totalNeed = BUCKETS.reduce((n, b) => n + need[b], 0);

    const lastAuthor = out.at(-1)?.authorId;
    const recentAuthors = new Map<string, number>();
    for (const r of out.slice(-o.authorWindow)) recentAuthors.set(r.authorId, (recentAuthors.get(r.authorId) ?? 0) + 1);
    const recentTopics = new Map<string, number>();
    for (const r of out.slice(-o.topicWindow)) if (r.topic) recentTopics.set(r.topic, (recentTopics.get(r.topic) ?? 0) + 1);
    const run = out.slice(-o.kindRun);
    // The kind that's had a run of `kindRun` in a row, if any.
    const runKind = run.length === o.kindRun && run.every((r) => r.kind === run[0]!.kind) ? run[0]!.kind : null;

    let bestIndex = -1;
    let bestValue = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const item = pool[i]!;
      if (pool.length > 1) {
        if (lastAuthor === item.authorId) continue;
        if ((recentAuthors.get(item.authorId) ?? 0) >= o.authorCap) continue;
      }

      let value = item.score;
      const topicRepeats = item.topic ? (recentTopics.get(item.topic) ?? 0) : 0;
      value -= topicRepeats * o.topicPenalty * top;
      if (runKind !== null && item.kind === runKind) value -= o.kindPenalty * top;

      if (inBlock(item.bucket) >= o.mix[item.bucket].max) value -= 2 * top;
      // Running out of room to meet the minimums: the kinds still owed come
      // first, best of each first.
      if (need[item.bucket] > 0 && totalNeed >= slotsLeft) value += 2 * top;
      else if (need[item.bucket] > 0) value += 0.15 * top;

      if (value > bestValue) {
        bestValue = value;
        bestIndex = i;
      }
    }
    if (bestIndex === -1) bestIndex = 0;
    out.push(pool.splice(bestIndex, 1)[0]!);
  }
  return out;
}
