/**
 * Demo content for local development: people, posts (text, photos, polls),
 * replies, likes, follows, editorial picks and a forum with messages — enough
 * to see the web app and the phone app working against the real API.
 *
 *   node --env-file=.env scripts/seed-demo.ts           add
 *   node --env-file=.env scripts/seed-demo.ts --remove  take it all out again
 *
 * Every demo account's email ends in @demo.forooms.local and every handle
 * starts with "demo_", which is how --remove finds them. Refuses to run with
 * NODE_ENV=production. Photos are from Unsplash (free under its licence).
 */
import mongoose, { Types } from "mongoose";
import { UserModel } from "../src/models/user.ts";
import { PostModel } from "../src/models/post.ts";
import { FollowModel } from "../src/models/follow.ts";
import { LikeModel } from "../src/models/like.ts";
import { ForumChannelModel, ForumMemberModel, ForumModel, ChannelMessageModel } from "../src/models/forum.ts";
import { hashPassword } from "../src/lib/password.ts";

if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo content in production.");
mongoose.set("strictQuery", true);
await mongoose.connect(process.env.MONGO_URL!);

const EMAIL = /@demo\.forooms\.local$/;

async function remove() {
  const users = await UserModel.find({ email: { $regex: EMAIL } }).setOptions({ sanitizeFilter: false }).select("_id").lean();
  const ids = users.map((u) => u._id);
  const forums = await ForumModel.find({ ownerId: { $in: ids } }).setOptions({ sanitizeFilter: false }).select("_id").lean();
  const forumIds = forums.map((f) => f._id);
  const opts = { sanitizeFilter: false };
  await Promise.all([
    PostModel.deleteMany({ authorId: { $in: ids } }).setOptions(opts),
    FollowModel.deleteMany({ $or: [{ followerId: { $in: ids } }, { followeeId: { $in: ids } }] }).setOptions(opts),
    LikeModel.deleteMany({ userId: { $in: ids } }).setOptions(opts),
    ForumModel.deleteMany({ _id: { $in: forumIds } }).setOptions(opts),
    ForumChannelModel.deleteMany({ forumId: { $in: forumIds } }).setOptions(opts),
    ForumMemberModel.deleteMany({ forumId: { $in: forumIds } }).setOptions(opts),
    ChannelMessageModel.deleteMany({ forumId: { $in: forumIds } }).setOptions(opts),
  ]);
  await UserModel.deleteMany({ _id: { $in: ids } }).setOptions(opts);
  console.log(`removed ${ids.length} demo accounts and their content`);
}

if (process.argv.includes("--remove")) {
  await remove();
  await mongoose.disconnect();
  process.exit(0);
}
await remove(); // re-seeding replaces the previous demo set

const photo = (id: string) => `https://images.unsplash.com/photo-${id}?w=1080&q=75&auto=format&fit=crop`;
const year = new Date().getFullYear();
const COLORS = ["#BCE7E1", "#F7DDD0", "#E7DDFC", "#F6E7A7", "#CFE8F8", "#F2C1B6"];

const PEOPLE = [
  ["ada", "Ada Mensah", "Mum of three. Asking what the shows are teaching."],
  ["kofi", "Kofi Boateng", "Youth worker. Coffee, football, honest questions."],
  ["lena", "Lena Ortiz", "Student. Figuring out who I am without the algorithm."],
  ["sam", "Sam Okafor", "Musician. Songs about doubt and hope."],
  ["grace", "Grace Lee", "Teacher. Media literacy nerd."],
  ["tomi", "Tomi Adeyemi", "Dad. Writer. Learning to listen."],
  ["noah", "Noah Williams", "Uni chaplain. Long walks, short sermons."],
  ["zara", "Zara Ahmed", "Designer. Noticing what ads want me to feel."],
] as const;

const users = await Promise.all(
  PEOPLE.map(async ([handle, name, bio], i) =>
    UserModel.create({
      handle: `demo_${handle}`,
      handleDisplay: `demo_${handle}`,
      displayName: name,
      bio,
      email: `${handle}@demo.forooms.local`,
      passwordHash: await hashPassword("demo-password-123"),
      birthYear: year - 22 - i * 4,
      avatarColor: COLORS[i % COLORS.length],
    }),
  ),
);
const u = (handle: string) => users.find((x) => x.handle === `demo_${handle}`)!;

type Seed = { by: string; body: string; topic: string; photos?: string[]; poll?: string[]; anon?: boolean; kind?: string; hoursAgo: number; featured?: boolean };
const POSTS: Seed[] = [
  { by: "ada", topic: "Media", hoursAgo: 2, featured: true, body: "My 7-year-old asked why the cartoon girl had to be ‘pretty to be brave’. I didn't have an answer ready. What do you say to that?" },
  { by: "lena", topic: "Identity", hoursAgo: 3, photos: ["1529156069898-49953e39b3ac"], body: "Deleted the comparison apps for a month. The first week was loud. The third week was quiet in a good way." },
  { by: "grace", topic: "Media", hoursAgo: 4, kind: "poll", poll: ["Before 8", "8–11", "12–15", "When they ask"], body: "At what age did you (or will you) start talking to your kids about how ads work?" },
  { by: "kofi", topic: "Purpose", hoursAgo: 5, photos: ["1517486808906-6ca8b3f04846"], body: "Spent the evening with the lads from the estate. Nobody wanted a lecture. They wanted someone to show up twice." },
  { by: "sam", topic: "Music", hoursAgo: 6, featured: true, body: "Wrote a song about doubt today. Turns out the honest verses are the ones people sing back." },
  { by: "zara", topic: "Culture", hoursAgo: 7, photos: ["1469474968028-56623f02e42e"], body: "Every billboard on my commute sold a feeling, not a product. Lonely → buy this. Tired → buy this. Noticing it changes it." },
  { by: "tomi", topic: "Family", hoursAgo: 8, body: "Asked my son what he thinks ‘being a man’ means. He quoted a streamer. We had a long, good talk after." },
  { by: "noah", topic: "Faith", hoursAgo: 9, kind: "question", body: "Honest question: where do you go when church feels like performance? Not looking for a fix, just stories." },
  { by: "lena", topic: "Mental health", hoursAgo: 10, anon: true, body: "Some days I'm fine and some days the group chat makes me feel invisible. Is that normal?" },
  { by: "grace", topic: "School", hoursAgo: 12, photos: ["1523240795612-9a054b0db644"], body: "Today my class spotted three persuasion tricks in one 30-second ad. Kids are sharper than the ads assume." },
  { by: "ada", topic: "Family", hoursAgo: 14, kind: "poll", poll: ["Screens off at dinner", "Phones in a basket at night", "One screen-free day", "Still figuring it out"], body: "What's the one screen rule that actually stuck in your house?" },
  { by: "kofi", topic: "Identity", hoursAgo: 16, body: "You are not your follower count. Say it twice if you need to." },
  { by: "zara", topic: "Media", hoursAgo: 18, photos: ["1511632765486-a01980e01a18", "1519681393784-d120267933ba"], body: "Two photos from the same afternoon. One I almost posted, one I actually lived." },
  { by: "noah", topic: "Grief", hoursAgo: 20, body: "Grief doesn't follow the five stages in order. It shows up in the cereal aisle. Be gentle with people this week." },
  { by: "sam", topic: "Culture", hoursAgo: 22, photos: ["1529070538774-1843cb3265df"], body: "Played a set at the youth centre. The loudest cheer was for the slow song about home." },
  { by: "tomi", topic: "Purpose", hoursAgo: 26, featured: true, body: "Small things done faithfully beat big things done for the camera." },
  { by: "lena", topic: "Relationships", hoursAgo: 30, kind: "question", body: "How do you disagree with a friend without it turning into a debate for an audience?" },
  { by: "grace", topic: "Culture", hoursAgo: 34, body: "A good question to ask of any show: what does it want me to believe is normal?" },
  { by: "ada", topic: "Prayer", hoursAgo: 40, kind: "prayer", body: "Pray for a friend whose daughter stopped talking to her this month. She's not giving up." },
  { by: "kofi", topic: "Music", hoursAgo: 46, photos: ["1490730141103-6cac27aaab94"], body: "Sunday playlist is up. Old hymns, new voices, one song that makes me cry every time." },
];

const created = [];
for (const s of POSTS) {
  const at = new Date(Date.now() - s.hoursAgo * 3600_000);
  created.push(
    await PostModel.create({
      authorId: u(s.by)._id,
      isAnonymous: Boolean(s.anon),
      kind: s.poll ? "poll" : (s.kind ?? "thought"),
      body: s.body,
      topic: s.topic,
      media: (s.photos ?? []).map((id) => ({ kind: "photo", url: photo(id), width: 1080, height: 1350 })),
      poll: s.poll ? { options: s.poll.map((text) => ({ text, votes: Math.floor(Math.random() * 40) + 3 })) } : null,
      featuredAt: s.featured ? new Date() : null,
      createdAt: at,
      updatedAt: at,
    }),
  );
}

// Follows, likes and replies so the feed has social proof and conversation.
for (const a of users) for (const b of users) if (a !== b && Math.random() < 0.45) await FollowModel.create({ followerId: a._id, followeeId: b._id });
for (const post of created) {
  for (const liker of users) {
    if (String(liker._id) === String(post.authorId) || Math.random() > 0.5) continue;
    await LikeModel.create({ userId: liker._id, postId: post._id });
    await PostModel.updateOne({ _id: post._id }, { $inc: { likeCount: 1, "stats.impressions": 6, "stats.viewers": 3 } });
  }
}
const REPLIES = [
  ["kofi", "I'd ask her what she thinks brave looks like. Kids usually answer better than the script."],
  ["grace", "We started naming the trick out loud: ‘that's the music making us feel sad so we'll buy it.’ It became a game."],
  ["noah", "Thank you for saying this plainly. Saving it for our youth group."],
  ["zara", "This is so good. The quiet in week three is real."],
];
for (const [i, post] of created.slice(0, 6).entries()) {
  for (const [who, body] of REPLIES.slice(0, 2 + (i % 3))) {
    if (String(u(who)._id) === String(post.authorId)) continue;
    await PostModel.create({ authorId: u(who)._id, body, parentId: post._id, rootId: post._id });
    await PostModel.updateOne({ _id: post._id }, { $inc: { replyCount: 1, "stats.meaningfulReplies": 1, "stats.participants": 1 } });
  }
}

// A forum with two rooms and a conversation.
const forum = await ForumModel.create({
  categoryId: "family",
  name: "Parents talking screens",
  description: "What our kids are watching, and how we talk about it at home.",
  ownerId: u("ada")._id,
  memberCount: users.length,
  activity: 12,
});
const [general, resources] = await ForumChannelModel.insertMany([
  { forumId: forum._id, name: "general", topic: "Say hello, share what's on your mind", position: 0 },
  { forumId: forum._id, name: "resources", topic: "Books, talks and tools that helped", position: 1 },
]);
await ForumMemberModel.insertMany(users.map((x, i) => ({ forumId: forum._id, userId: x._id, role: i === 0 ? "owner" : i === 1 ? "moderator" : "member" })));
const CHAT = [
  ["ada", "Welcome everyone! What's one show you've had to talk through with your kids recently?"],
  ["tomi", "Anything with influencers in it. My son wants to be one now."],
  ["grace", "Same in my class. We ask ‘who is paying for this video?’ and it clicks fast."],
  ["kofi", "With teens it helps to ask what they think first, before we say anything."],
  ["ada", "Love that. Listening before lecturing."],
];
for (const [i, [who, body]] of CHAT.entries()) {
  const at = new Date(Date.now() - (CHAT.length - i) * 7 * 60_000);
  await ChannelMessageModel.create({ forumId: forum._id, channelId: general!._id, authorId: u(who)._id, body, createdAt: at, updatedAt: at });
}
await ForumChannelModel.updateOne({ _id: general!._id }, { $set: { messageCount: CHAT.length, lastMessageAt: new Date() } });
void resources;

console.log(`seeded ${users.length} people, ${created.length} posts, replies, likes, follows and a forum`);
console.log(`sign in as any of them with  <name>@demo.forooms.local / demo-password-123  (e.g. ada@demo.forooms.local)`);
await mongoose.disconnect();
void Types;
