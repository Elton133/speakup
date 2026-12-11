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

export function rerank<T extends Ranked>(items: T[], opts: Partial<RerankOptions> = {}): T[] {
  const o = { ...DEFAULT_RERANK, ...opts };
  const pool = [...items].sort((a, b) => b.score - a.score);
  const out: T[] = [];
  const top = pool[0]?.score || 1;

  while (pool.length) {
    const block = out.slice(out.length - (out.length % 10));
    const slotsLeft = 10 - block.length;
    const inBlock = (b: Bucket) => block.filter((i) => i.bucket === b).length;
    const available = (b: Bucket) => pool.some((i) => i.bucket === b);
    const need = Object.fromEntries(
      BUCKETS.map((b) => [b, available(b) ? Math.max(0, o.mix[b].min - inBlock(b)) : 0]),
    ) as Record<Bucket, number>;
    const totalNeed = BUCKETS.reduce((n, b) => n + need[b], 0);

    let bestIndex = -1;
    let bestValue = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const item = pool[i]!;
      const recent = out.slice(-o.authorWindow);
      if (pool.length > 1) {
        if (out.at(-1)?.authorId === item.authorId) continue;
        if (recent.filter((r) => r.authorId === item.authorId).length >= o.authorCap) continue;
      }

      let value = item.score;
      const topicRepeats = item.topic ? out.slice(-o.topicWindow).filter((r) => r.topic === item.topic).length : 0;
      value -= topicRepeats * o.topicPenalty * top;
      const run = out.slice(-o.kindRun);
      if (run.length === o.kindRun && run.every((r) => r.kind === item.kind)) value -= o.kindPenalty * top;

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
