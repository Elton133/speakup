/**
 * End-to-end check that the feed learns. Seeds a throwaway database with
 * users and posts, gives simulated people hidden tastes, lets them scroll the
 * real feed (build → dwell/skip/like through the real signal code), and
 * measures how much of their feed matches their taste as rounds go by.
 *
 *   node --env-file=.env scripts/simulate-feed.ts
 *
 * Uses `<MONGO_URL database>_sim` and drops it at the end. Never point this at
 * production.
 */
import mongoose, { Types } from "mongoose";
import { UserModel } from "../src/models/user.ts";
import { PostModel } from "../src/models/post.ts";
import { FollowModel } from "../src/models/follow.ts";
import { LikeModel } from "../src/models/like.ts";
import { buildFeed, createSession, markServed } from "../src/modules/feed/build.ts";
import { TasteModel } from "../src/models/taste.ts";
import { recordSignal, recordViews } from "../src/modules/feed/signals.ts";

const url = new URL(process.env.MONGO_URL ?? "mongodb://127.0.0.1:27017/speakup");
if (process.env.NODE_ENV === "production") throw new Error("Refusing to run against production.");
url.pathname = `${url.pathname.replace(/\/$/, "") || "/speakup"}_sim`;
mongoose.set("strictQuery", true);
mongoose.set("sanitizeFilter", true);
await mongoose.connect(url.toString());
await mongoose.connection.dropDatabase();
await mongoose.syncIndexes();

const TOPICS = ["Prayer", "Identity", "Media", "Family", "Purpose", "Grief", "Music", "School"];
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;

// 60 authors, 2000 posts over the last three days.
const users = await UserModel.insertMany(
  Array.from({ length: 60 }, (_, i) => ({
    handle: `user${i}`,
    handleDisplay: `user${i}`,
    displayName: `User ${i}`,
    email: `user${i}@sim.test`,
  })),
);
const now = Date.now();
const posts = await PostModel.insertMany(
  Array.from({ length: 2000 }, (_, i) => {
    const topic = pick(TOPICS);
    return {
      authorId: pick(users)._id,
      kind: pick(["thought", "question", "prayer", "testimony"]),
      body: `Post ${i} about ${topic.toLowerCase()} and what it taught me this week`,
      topic,
      topicKey: topic.toLowerCase(),
      isAnonymous: rand() < 0.1,
      createdAt: new Date(now - rand() * 3 * 24 * 3600_000),
    };
  }),
);
// The editorial team features 15 posts.
await PostModel.updateMany({ _id: mongoose.trusted({ $in: posts.slice(0, 15).map((p) => p._id) }) }, { $set: { featuredAt: new Date() } });
const topicOf = new Map(posts.map((p) => [String(p._id), p.topic!]));
const anonymous = new Set(posts.filter((p) => p.isAnonymous).map((p) => String(p._id)));
console.log(`seeded ${users.length} users, ${posts.length} posts, ${TOPICS.length} topics`);

// Simulated people: each secretly loves two topics.
const people = users.slice(0, 30).map((u, i) => ({
  id: String(u._id),
  subject: `u:${u._id}`,
  loves: new Set([TOPICS[i % TOPICS.length]!, TOPICS[(i + 3) % TOPICS.length]!]),
}));
// A few follows so the following/network sources have something.
for (const p of people.slice(0, 10)) {
  await FollowModel.create({ followerId: p.id, followeeId: pick(users)._id }).catch(() => {});
}

/** One scroll: build a feed, look at the top 20, react the way this person would. */
async function scroll(person: (typeof people)[number]) {
  // Through the real session path, so "already served" is exercised too.
  const session = await createSession(person.subject);
  const items = session.items.slice(0, 20);
  await markServed(session.id, items.length);
  const views = [];
  let hits = 0;
  for (const item of items) {
    const loved = person.loves.has(topicOf.get(item.postId)!);
    if (loved) hits++;
    views.push({ subject: person.subject, postId: item.postId, dwellMs: loved ? 9000 : 400 });
    if (loved && rand() < 0.35) {
      const inserted = await LikeModel.updateOne(
        { userId: person.id, postId: item.postId },
        { $setOnInsert: { userId: person.id, postId: item.postId } },
        { upsert: true },
      );
      if (inserted.upsertedCount) {
        await PostModel.updateOne({ _id: item.postId }, { $inc: { likeCount: 1 } });
        await recordSignal({ subject: person.subject, postId: item.postId, type: "like" });
      }
    }
  }
  await recordViews(views);
  return { hits, total: items.length, items, topics: new Set(items.map((i) => topicOf.get(i.postId))).size };
}

console.log("\nround  match-rate  topics-in-top-20   (match = share of feed in each person's two loved topics; random ≈ 25%)");
for (let round = 1; round <= 8; round++) {
  let hits = 0;
  let total = 0;
  let topics = 0;
  for (const person of people) {
    const r = await scroll(person);
    hits += r.hits;
    total += r.total;
    topics += r.topics;
  }
  const rate = ((100 * hits) / Math.max(total, 1)).toFixed(1);
  console.log(`  ${round}    ${rate.padStart(5)}%   ${(topics / people.length).toFixed(1)} of 8          ${"█".repeat(Math.round(Number(rate) / 2.5))}`);
}

// Checks beyond relevance.
const sample = await buildFeed(people[0]!.subject);
const top20 = sample.slice(0, 20);
const authorOf = new Map(posts.map((p) => [String(p._id), String(p.authorId)]));
let backToBack = 0;
for (let i = 1; i < top20.length; i++) {
  if (authorOf.get(top20[i]!.postId) === authorOf.get(top20[i - 1]!.postId)) backToBack++;
}
const leaked = sample.filter((i) => anonymous.has(i.postId) && /follow/i.test(i.reason ?? "") && !/people you follow liked|someone you follow/i.test(i.reason ?? ""));
const sources = top20.reduce<Record<string, number>>((m, i) => ((m[i.source] = (m[i.source] ?? 0) + 1), m), {});

// Mix of the first block of ten for person 0.
const BUCKET: Record<string, string> = { following: "community", network: "community", editorial: "editorial", similar: "interest", interest: "interest", trending: "discovery", fresh: "discovery" };
const mix = sample.slice(0, 10).reduce<Record<string, number>>((m, i) => ((m[BUCKET[i.source]!] = (m[BUCKET[i.source]!] ?? 0) + 1), m), {});

// A brand-new member who picked two interests at onboarding.
const newcomer = await UserModel.create({ handle: "newcomer", handleDisplay: "newcomer", displayName: "New", email: "new@sim.test", interests: ["grief", "music"] });
const firstFeed = (await buildFeed(`u:${newcomer._id}`)).slice(0, 20);
const chosenShare = firstFeed.filter((i) => ["Grief", "Music"].includes(topicOf.get(i.postId)!)).length;
const editorialShare = firstFeed.filter((i) => i.source === "editorial").length;

// A 15-year-old scrolls and lingers; nothing behavioural may be learned.
const teen = await UserModel.create({ handle: "teen", handleDisplay: "teen", displayName: "Teen", email: "teen@sim.test", birthYear: new Date().getFullYear() - 15 });
const teenFeed = (await buildFeed(`u:${teen._id}`)).slice(0, 20);
await recordViews(teenFeed.map((i) => ({ subject: `u:${teen._id}`, postId: i.postId, dwellMs: 9000 })));
for (const i of teenFeed.slice(0, 5)) await recordSignal({ subject: `u:${teen._id}`, postId: i.postId, type: "like" });
const teenTaste = await TasteModel.findOne({ subject: `u:${teen._id}` }).lean();

const guest = await createSession(`d:${new Types.ObjectId().toHexString()}abcdef`);
console.log(`\nsame author back-to-back in top 20: ${backToBack}`);
console.log(`anonymous posts with an author-revealing reason: ${leaked.length}`);
console.log(`top-20 sources for person 0:`, sources);
console.log(`sample reasons:`, [...new Set(top20.map((i) => i.reason).filter(Boolean))].slice(0, 5));
console.log(`brand-new guest gets a feed of ${guest.items.length} posts`);
console.log(`first block of ten for person 0:`, mix);
console.log(`newcomer (chose Grief + Music): ${chosenShare}/20 on chosen topics, ${editorialShare}/20 editorial picks`);
console.log(`15-year-old after scrolling and liking: learned topics = ${teenTaste ? Object.keys(teenTaste.topics ?? {}).length : 0} (must be 0)`);

await mongoose.connection.dropDatabase();
await mongoose.disconnect();
