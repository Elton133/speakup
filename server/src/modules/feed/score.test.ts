import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DAY,
  SIGNAL_WEIGHT,
  TASTE_HALF_LIFE,
  WEIGHTS,
  bump,
  conversation,
  decay,
  dwellDelta,
  expectedDwellMs,
  factors,
  isMeaningful,
  quality,
  readWeight,
  sampleBeta,
  score,
  splitFor,
  type Features,
  type PostStats,
} from "./score.ts";
import { rerank, type Ranked } from "./rerank.ts";

const stats = (over: Partial<PostStats> = {}): PostStats => ({
  impressions: 0,
  viewers: 0,
  dwellMs: 0,
  opens: 0,
  saves: 0,
  shares: 0,
  reactions: 0,
  seeMore: 0,
  seeLess: 0,
  reports: 0,
  heat: 0,
  heatAt: new Date(),
  ...over,
});

const base: Features = {
  topic: 0,
  author: 0,
  kind: 0,
  explicitTopic: false,
  follows: false,
  networkLikes: 0,
  similar: 0,
  quality: 1,
  conversation: 0,
  ageMs: 6 * 3600_000,
  editorial: false,
  seen: false,
  limited: false,
};

test("interests halve every half-life", () => {
  const now = Date.now();
  assert.equal(Math.round(decay(8, now - TASTE_HALF_LIFE, now, TASTE_HALF_LIFE)), 4);
  const w = bump({ w: 4, t: new Date(now - TASTE_HALF_LIFE) }, 1, now);
  assert.ok(Math.abs(w.w - 3) < 1e-9);
  assert.ok(Math.abs(readWeight(w, now + TASTE_HALF_LIFE) - 1.5) < 1e-9);
});

test("one sitting cannot pin an interest forever", () => {
  let w = undefined as ReturnType<typeof bump> | undefined;
  for (let i = 0; i < 500; i++) w = bump(w, 3, Date.now());
  assert.equal(w!.w, 40);
});

test("a skip is negative, lingering is positive and capped", () => {
  const expected = expectedDwellMs({ body: "a short line about courage", media: [] });
  assert.ok(dwellDelta(expected * 0.1, expected) < 0);
  assert.ok(dwellDelta(expected, expected) > 0);
  assert.equal(dwellDelta(expected * 50, expected), dwellDelta(expected * 2, expected));
});

test("video dwell is judged against the clip length", () => {
  assert.equal(expectedDwellMs({ body: "", media: [{ kind: "video", durationMs: 30_000 }] }), 30_000);
});

test("quality is smoothed: two views and a like is not a hit", () => {
  const lucky = quality({ likes: 1, replies: 0, stats: stats({ viewers: 2, impressions: 2 }) });
  const proven = quality({ likes: 300, replies: 40, stats: stats({ viewers: 1000, impressions: 1200 }) });
  assert.ok(proven > lucky, `${proven} should beat ${lucky}`);
});

test("see-less and reports drag quality down", () => {
  const fine = quality({ likes: 20, replies: 2, stats: stats({ viewers: 200 }) });
  const disliked = quality({ likes: 20, replies: 2, stats: stats({ viewers: 200, seeLess: 15, reports: 3 }) });
  assert.ok(disliked < fine);
});

test("Beta sampler has the right mean", () => {
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let sum = 0;
  for (let i = 0; i < 4000; i++) sum += sampleBeta(2, 8, rand);
  assert.ok(Math.abs(sum / 4000 - 0.2) < 0.02);
});

test("the six factor weights sum to 1", () => {
  assert.equal(Object.values(WEIGHTS).reduce((a, b) => a + b, 0).toFixed(6), "1.000000");
});

test("relevance beats popularity: the football example", () => {
  // Someone who reads about digital culture and parenting.
  const selfWorth = score({ ...base, topic: 0.95, quality: 1.2, ageMs: 2 * 3600_000 });
  const parenting = score({ ...base, topic: 0.85, quality: 1.1, ageMs: 4 * 3600_000 });
  // Far more popular (high quality evidence) and fresher, but off-interest.
  const football = score({ ...base, topic: 0.1, quality: 4, ageMs: 1 * 3600_000 });
  assert.ok(selfWorth > football, `${selfWorth} vs ${football}`);
  assert.ok(parenting > football, `${parenting} vs ${football}`);
});

test("interest, community and recency each raise the score", () => {
  const s0 = score(base);
  assert.ok(score({ ...base, topic: 0.8 }) > s0);
  assert.ok(score({ ...base, explicitTopic: true }) > s0);
  assert.ok(score({ ...base, follows: true }) > s0);
  assert.ok(score({ ...base, ageMs: 0 }) > score({ ...base, ageMs: 5 * DAY }));
});

test("dislike, seen and limited authors scale the score down", () => {
  const s0 = score(base);
  assert.ok(score({ ...base, topic: -0.9 }) < s0 * 0.5);
  assert.ok(score({ ...base, seen: true }) < s0);
  assert.ok(score({ ...base, limited: true }) < s0);
});

test("discovery rewards good posts on unfamiliar ground", () => {
  const familiar = factors({ ...base, topic: 0.9, quality: 2 }).discovery;
  const unfamiliar = factors({ ...base, topic: 0, quality: 2 }).discovery;
  assert.ok(unfamiliar > familiar);
});

test("conversation rewards many voices, not a two-person argument", () => {
  const argument = conversation({ likes: 0, replies: 40, stats: stats({ meaningfulReplies: 30, participants: 2 }) });
  const discussion = conversation({ likes: 0, replies: 40, stats: stats({ meaningfulReplies: 30, participants: 25 }) });
  assert.ok(discussion > argument * 2, `${discussion} vs ${argument}`);
});

test("one-word replies do not count as conversation", () => {
  assert.equal(isMeaningful("amen"), false);
  assert.equal(isMeaningful("This is exactly what I needed to hear today after a really hard week at school"), true);
});

test("a report steers away from the author, never the topic", () => {
  assert.equal(splitFor("report").topic, 0);
  assert.ok(splitFor("report").author > 0);
  assert.ok(splitFor("save").topic > 0);
});

test("weak taps weigh less than deliberate choices", () => {
  assert.ok(SIGNAL_WEIGHT.save > SIGNAL_WEIGHT.like);
  assert.ok(SIGNAL_WEIGHT.reply > SIGNAL_WEIGHT.like);
  assert.ok(SIGNAL_WEIGHT.like > SIGNAL_WEIGHT.open);
});

const item = (id: string, authorId: string, score: number, over: Partial<Ranked> = {}): Ranked => ({
  id,
  authorId,
  topic: `t${id}`,
  kind: "thought",
  source: "interest",
  bucket: "interest",
  score,
  ...over,
});

test("re-rank never shows the same author twice in a row", () => {
  const out = rerank([item("a1", "A", 0.99), item("a2", "A", 0.98), item("a3", "A", 0.97), item("b1", "B", 0.5), item("c1", "C", 0.4)]);
  for (let i = 1; i < out.length - 1; i++) assert.notEqual(out[i]!.authorId, out[i - 1]!.authorId);
  assert.equal(out[0]!.id, "a1");
});

test("re-rank caps an author per window", () => {
  const items = Array.from({ length: 30 }, (_, i) =>
    item(`x${i}`, i < 10 ? "A" : `U${i}`, i < 10 ? 0.9 - i * 0.001 : 0.5 - i * 0.001),
  );
  assert.ok(rerank(items).slice(0, 10).filter((i) => i.authorId === "A").length <= 2);
});

test("each block of ten meets the mix: community, discovery and editorial included", () => {
  const items = [
    ...Array.from({ length: 30 }, (_, i) => item(`i${i}`, `I${i}`, 0.9 - i * 0.005)),
    ...Array.from({ length: 6 }, (_, i) => item(`c${i}`, `C${i}`, 0.2, { bucket: "community", source: "following" })),
    ...Array.from({ length: 6 }, (_, i) => item(`d${i}`, `D${i}`, 0.15, { bucket: "discovery", source: "fresh" })),
    ...Array.from({ length: 3 }, (_, i) => item(`e${i}`, `E${i}`, 0.1, { bucket: "editorial", source: "editorial" })),
  ];
  const block = rerank(items).slice(0, 10);
  const count = (b: string) => block.filter((i) => i.bucket === b).length;
  assert.ok(count("community") >= 2, `community ${count("community")}`);
  assert.ok(count("discovery") >= 2 && count("discovery") <= 3, `discovery ${count("discovery")}`);
  assert.ok(count("editorial") >= 1, `editorial ${count("editorial")}`);
  assert.ok(count("interest") >= 4, `interest ${count("interest")}`);
});

test("when a kind has nothing to offer, the others fill in", () => {
  const items = Array.from({ length: 12 }, (_, i) => item(`i${i}`, `I${i}`, 0.9 - i * 0.01));
  assert.equal(rerank(items).length, 12);
});
