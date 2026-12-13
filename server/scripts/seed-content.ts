/**
 * Starter content for a live Forooms: voices, posts across the twenty
 * topics, replies, likes, follows, editorial picks and forums — so the app
 * isn't empty on day one.
 *
 *   node --env-file=.env scripts/seed-content.ts            add (replaces a previous run)
 *   node --env-file=.env scripts/seed-content.ts --remove   take it all out
 *
 * Safe for production:
 *  - the accounts have NO password, so nobody can sign in as them;
 *  - their emails end in .invalid (a reserved domain that can never receive
 *    mail), which is also how --remove finds them;
 *  - posts are written straight to the database as live, team-authored
 *    content (they don't go through moderation).
 *
 * Works on networks that can't resolve mongodb+srv:// (see connect()).
 */
import dns from "node:dns";
import mongoose from "mongoose";
import { UserModel } from "../src/models/user.ts";
import { PostModel } from "../src/models/post.ts";
import { FollowModel } from "../src/models/follow.ts";
import { LikeModel } from "../src/models/like.ts";
import { ForumChannelModel, ForumMemberModel, ForumModel, ChannelMessageModel } from "../src/models/forum.ts";

const EMAIL_DOMAIN = "seed.forooms.invalid";

/**
 * Connects with MONGO_URL. If the local network can't do the DNS lookups a
 * mongodb+srv:// address needs, it finds the cluster's hosts through public
 * DNS and connects to them directly instead (credentials unchanged).
 */
async function connect() {
  const url = process.env.MONGO_URL!;
  try {
    await mongoose.connect(url, { serverSelectionTimeoutMS: 15000 });
    return;
  } catch (err) {
    if (!url.startsWith("mongodb+srv://")) throw err;
    console.log("direct DNS failed; resolving the cluster through public DNS");
  }
  const u = new URL(url);
  const resolver = new dns.promises.Resolver({ timeout: 5000, tries: 3 });
  resolver.setServers(["1.1.1.1", "8.8.8.8"]);
  const hosts = await resolver.resolveSrv(`_mongodb._tcp.${u.hostname}`);
  const params = new URLSearchParams(u.search);
  params.set("tls", "true");
  if (!params.has("authSource")) params.set("authSource", "admin");
  const auth = u.username ? `${u.username}${u.password ? `:${u.password}` : ""}@` : "";
  const direct = `mongodb://${auth}${hosts.map((h) => `${h.name}:${h.port}`).join(",")}${u.pathname || "/"}?${params}`;
  await mongoose.connect(direct, { serverSelectionTimeoutMS: 20000 });
}

mongoose.set("strictQuery", true);
await connect();
console.log(`connected to database "${mongoose.connection.name}"`);

async function remove() {
  const opts = { sanitizeFilter: false };
  const users = await UserModel.find({ email: { $regex: `@${EMAIL_DOMAIN.replace(/\./g, "\\.")}$` } }).setOptions(opts).select("_id").lean();
  const ids = users.map((u) => u._id);
  const forums = await ForumModel.find({ ownerId: { $in: ids } }).setOptions(opts).select("_id").lean();
  const forumIds = forums.map((f) => f._id);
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
  console.log(`removed ${ids.length} seed accounts and everything they made`);
}

if (process.argv.includes("--remove")) {
  await remove();
  await mongoose.disconnect();
  process.exit(0);
}
await remove();

const year = new Date().getFullYear();
const photo = (id: string) => `https://images.unsplash.com/photo-${id}?w=1080&q=75&auto=format&fit=crop`;
const COLORS = ["#BCE7E1", "#F7DDD0", "#E7DDFC", "#F6E7A7", "#CFE8F8", "#F2C1B6", "#D9F2C9", "#FAD4E4"];

const VOICES = [
  ["esi_writes", "Esi Owusu", "Teacher by day, journaling by night. Asking better questions."],
  ["kwame.thinks", "Kwame Asante", "Engineer. Curious about how technology shapes us."],
  ["naa_ama", "Naa Ama Lartey", "Mum of two. Raising kids in a loud world."],
  ["joel_reads", "Joel Mensah", "History nerd. Football on weekends."],
  ["adwoa.b", "Adwoa Boateng", "Nurse. Mental health matters."],
  ["yaw_builds", "Yaw Darko", "Small business owner. Learning in public."],
  ["selorm", "Selorm Agbeko", "Law student. Fairness, freedom and footnotes."],
  ["efua.k", "Efua Koomson", "Climate and community. Plant more trees."],
  ["dela_m", "Dela Mawuli", "Musician and storyteller."],
  ["abena.p", "Abena Pokua", "Psychology student. People are fascinating."],
] as const;

const voices = await UserModel.insertMany(
  VOICES.map(([handle, name, bio], i) => ({
    handle: handle.toLowerCase(),
    handleDisplay: handle,
    displayName: name,
    bio,
    email: `${handle.replace(/[^a-z0-9]/gi, "")}@${EMAIL_DOMAIN}`,
    passwordHash: null, // nobody can sign in as a seed voice
    birthYear: year - 24 - i * 3,
    avatarColor: COLORS[i % COLORS.length],
  })),
);
const by = (handle: string) => voices.find((v) => v.handle === handle.toLowerCase())!;

type Seed = { who: string; topic: string; body: string; kind?: string; poll?: string[]; photo?: string; hoursAgo: number; featured?: boolean };

const POSTS: Seed[] = [
  { who: "dela_m", topic: "Religion & Spirituality", hoursAgo: 2, featured: true, body: "Is faith something you inherit or something you choose? I grew up with mine and only started questioning it at 25. Honest answers welcome." },
  { who: "esi_writes", topic: "Religion & Spirituality", hoursAgo: 30, kind: "question", body: "How do you talk respectfully with friends who believe something very different from you?" },
  { who: "selorm", topic: "Politics & Governance", hoursAgo: 4, kind: "poll", poll: ["Very likely", "Maybe", "Not at all"], body: "If young people voted in larger numbers, would leaders change their priorities?" },
  { who: "joel_reads", topic: "Politics & Governance", hoursAgo: 40, body: "A good leader is measured less by speeches and more by what still works ten years after they leave office." },
  { who: "abena.p", topic: "Relationships & Love", hoursAgo: 3, featured: true, body: "Hot take: compatibility matters more than chemistry. Chemistry starts things; compatibility keeps them going. Agree?" },
  { who: "naa_ama", topic: "Relationships & Love", hoursAgo: 26, kind: "question", body: "What's one thing you wish someone had told you about friendship in your twenties?" },
  { who: "naa_ama", topic: "Family & Parenting", hoursAgo: 5, body: "My 8-year-old asked why the cartoon hero had to be rich to be happy. We talked about it for 20 minutes. Kids notice everything." },
  { who: "yaw_builds", topic: "Family & Parenting", hoursAgo: 52, kind: "poll", poll: ["Before 10", "10–13", "14–16", "17+"], body: "At what age should a child get their own smartphone?" },
  { who: "esi_writes", topic: "Education & Learning", hoursAgo: 6, photo: "1523240795612-9a054b0db644", body: "Asked my class what school should teach that it doesn't. Top answers: money, cooking, and how to disagree without fighting." },
  { who: "kwame.thinks", topic: "Education & Learning", hoursAgo: 60, body: "A degree opens the first door. Curiosity opens all the others." },
  { who: "yaw_builds", topic: "Money & Finance", hoursAgo: 7, body: "First year of business taught me this: profit is a number, cash flow is oxygen. Learn the difference early." },
  { who: "joel_reads", topic: "Money & Finance", hoursAgo: 48, kind: "question", body: "What's the money lesson your parents taught you that you still live by?" },
  { who: "dela_m", topic: "Culture & Traditions", hoursAgo: 8, photo: "1529156069898-49953e39b3ac", body: "Taught my nephew a folk song my grandmother sang to me. Some things are worth carrying forward." },
  { who: "efua.k", topic: "Culture & Traditions", hoursAgo: 70, kind: "question", body: "Which tradition from your culture would you never let fade? And which one do you think needs to change?" },
  { who: "adwoa.b", topic: "Health & Well-being", hoursAgo: 9, featured: true, body: "Reminder from a nurse: rest is not laziness. Your body keeps the score of every skipped night of sleep." },
  { who: "abena.p", topic: "Health & Well-being", hoursAgo: 33, body: "It's okay to not be okay. It's also okay to ask for help before things get really heavy." },
  { who: "kwame.thinks", topic: "Technology & Innovation", hoursAgo: 10, kind: "poll", poll: ["Excited", "Worried", "A bit of both"], body: "How do you feel about AI becoming part of everyday life?" },
  { who: "kwame.thinks", topic: "Technology & Innovation", hoursAgo: 44, body: "Every app you use for free is paid for by your attention. Worth asking what it's training you to want." },
  { who: "abena.p", topic: "Human Behaviour", hoursAgo: 11, body: "Jealousy is often just information: it points at something we want but haven't admitted to wanting." },
  { who: "esi_writes", topic: "Human Behaviour", hoursAgo: 56, kind: "question", body: "Why do we find it easier to forgive strangers than the people closest to us?" },
  { who: "efua.k", topic: "Society & Social Issues", hoursAgo: 12, body: "Unemployment isn't only an economic problem. It quietly takes people's sense of usefulness. That's worth talking about more." },
  { who: "selorm", topic: "Society & Social Issues", hoursAgo: 65, kind: "question", body: "What's one small thing a neighbourhood can do that actually reduces inequality?" },
  { who: "selorm", topic: "Law, Justice & Rights", hoursAgo: 13, body: "Freedom of speech protects your right to speak. It doesn't protect you from the consequences of what you say. Both matter." },
  { who: "joel_reads", topic: "Law, Justice & Rights", hoursAgo: 80, kind: "poll", poll: ["Punishment", "Rehabilitation", "Both equally"], body: "What should a justice system prioritise?" },
  { who: "yaw_builds", topic: "Business & Entrepreneurship", hoursAgo: 14, photo: "1517486808906-6ca8b3f04846", body: "Customers don't remember your logo. They remember how you treated them when something went wrong." },
  { who: "kwame.thinks", topic: "Business & Entrepreneurship", hoursAgo: 75, kind: "question", body: "What's the most useful advice you've had about starting something of your own?" },
  { who: "dela_m", topic: "Personal Development", hoursAgo: 15, featured: true, body: "Discipline is choosing what you want most over what you want now. I'm still practising." },
  { who: "adwoa.b", topic: "Personal Development", hoursAgo: 50, body: "Failure isn't the opposite of success. Quitting is. Failure is just tuition." },
  { who: "efua.k", topic: "Environment & Nature", hoursAgo: 16, photo: "1469474968028-56623f02e42e", body: "Planted 40 trees with our youth group this weekend. Tired hands, full hearts." },
  { who: "naa_ama", topic: "Environment & Nature", hoursAgo: 88, kind: "question", body: "What's one habit you changed for the environment that actually stuck?" },
  { who: "joel_reads", topic: "Sports & Recreation", hoursAgo: 17, body: "Football taught me more about teamwork than any workshop ever did. You win together, you lose together." },
  { who: "dela_m", topic: "Sports & Recreation", hoursAgo: 66, kind: "poll", poll: ["Talent", "Hard work", "Coaching", "Luck"], body: "What matters most in becoming a great athlete?" },
  { who: "dela_m", topic: "Entertainment & Media", hoursAgo: 18, body: "Every song, show and ad teaches us something about what's normal. Worth noticing what you're learning without trying." },
  { who: "abena.p", topic: "Entertainment & Media", hoursAgo: 90, kind: "question", body: "Which film or song genuinely changed the way you see something?" },
  { who: "esi_writes", topic: "Philosophy & Morality", hoursAgo: 19, body: "Is it ever right to lie to protect someone's feelings? I go back and forth on this one." },
  { who: "selorm", topic: "Philosophy & Morality", hoursAgo: 95, kind: "question", body: "If nobody would ever find out, would you still do the right thing? Why?" },
  { who: "adwoa.b", topic: "Work & Career", hoursAgo: 20, body: "A job pays the bills. A purpose pays the soul. Lucky are the people who find both in one place." },
  { who: "yaw_builds", topic: "Work & Career", hoursAgo: 100, kind: "poll", poll: ["Salary", "Growth", "Flexibility", "Purpose"], body: "What matters most to you in a job?" },
  { who: "joel_reads", topic: "History & World Affairs", hoursAgo: 21, photo: "1519681393784-d120267933ba", body: "Independence wasn't the end of the story, just the beginning of a harder one. History is patient like that." },
  { who: "kwame.thinks", topic: "History & World Affairs", hoursAgo: 110, kind: "question", body: "Which moment in history do you wish more young people knew about?" },
];

const now = Date.now();
const posts = [];
for (const s of POSTS) {
  const at = new Date(now - s.hoursAgo * 3600_000);
  posts.push(
    await PostModel.create({
      authorId: by(s.who)._id,
      kind: s.poll ? "poll" : (s.kind ?? "thought"),
      body: s.body,
      topic: s.topic,
      media: s.photo ? [{ kind: "photo", url: photo(s.photo), width: 1080, height: 1350 }] : [],
      poll: s.poll ? { options: s.poll.map((text) => ({ text, votes: 3 + Math.floor(Math.random() * 30) })) } : null,
      featuredAt: s.featured ? new Date() : null,
      createdAt: at,
      updatedAt: at,
    }),
  );
}

// Follows, likes and a few thoughtful replies, so the feed has life.
for (const a of voices) for (const b of voices) if (a !== b && Math.random() < 0.4) await FollowModel.create({ followerId: a._id, followeeId: b._id });
for (const p of posts) {
  for (const v of voices) {
    if (String(v._id) === String(p.authorId) || Math.random() > 0.45) continue;
    await LikeModel.create({ userId: v._id, postId: p._id });
    await PostModel.updateOne({ _id: p._id }, { $inc: { likeCount: 1, "stats.impressions": 6, "stats.viewers": 3 } });
  }
}
const REPLIES: Record<string, [string, string][]> = {
  "Is faith something you inherit": [
    ["esi_writes", "Inherited first, chosen later. The questioning made it mine rather than my parents'."],
    ["abena.p", "I think the choosing never really stops. It's renewed every hard season."],
  ],
  "Hot take: compatibility": [
    ["naa_ama", "Agree. Chemistry got us talking; shared values got us through year three."],
    ["dela_m", "Both matter, but you can grow compatibility. You can't fake chemistry forever."],
  ],
  "Reminder from a nurse": [["kwame.thinks", "Needed this. Logging off at a decent hour tonight."]],
  "Discipline is choosing": [["yaw_builds", "Writing this on a sticky note above my desk."]],
};
for (const p of posts) {
  const key = Object.keys(REPLIES).find((k) => p.body.startsWith(k));
  if (!key) continue;
  for (const [who, body] of REPLIES[key]!) {
    await PostModel.create({ authorId: by(who)._id, body, parentId: p._id, rootId: p._id });
    await PostModel.updateOne({ _id: p._id }, { $inc: { replyCount: 1, "stats.meaningfulReplies": 1, "stats.participants": 1 } });
  }
}

// Forums: spaces run by creators and brands.
const FORUMS = [
  { owner: "naa_ama", categoryId: "family", name: "Raising kids in a loud world", description: "Parents comparing notes on screens, values and what our kids are learning.", channels: ["general", "screens-and-media", "wins-this-week"] },
  { owner: "kwame.thinks", categoryId: "technology", name: "Tech, attention and us", description: "How apps, AI and the internet shape what we think and want.", channels: ["general", "ai", "digital-habits"] },
  { owner: "dela_m", categoryId: "growth", name: "Young and figuring it out", description: "Career, money, faith, relationships: the big questions of your twenties.", channels: ["general", "careers", "honest-questions"] },
];
for (const f of FORUMS) {
  const forum = await ForumModel.create({ categoryId: f.categoryId, name: f.name, description: f.description, ownerId: by(f.owner)._id, memberCount: voices.length, activity: 8 });
  const channels = await ForumChannelModel.insertMany(f.channels.map((name, position) => ({ forumId: forum._id, name, position })));
  await ForumMemberModel.insertMany(voices.map((v) => ({ forumId: forum._id, userId: v._id, role: v.handle === f.owner.toLowerCase() ? "owner" : "member" })));
  const opener = await ChannelMessageModel.create({ forumId: forum._id, channelId: channels[0]!._id, authorId: by(f.owner)._id, body: `Welcome! Say hello and tell us what brought you to “${f.name}”.` });
  await ForumChannelModel.updateOne({ _id: channels[0]!._id }, { $set: { messageCount: 1, lastMessageAt: opener.createdAt } });
}

console.log(`seeded ${voices.length} voices, ${posts.length} posts across 20 topics, replies, likes, follows and ${FORUMS.length} forums`);
console.log("remove it any time with: node --env-file=.env scripts/seed-content.ts --remove");
await mongoose.disconnect();
