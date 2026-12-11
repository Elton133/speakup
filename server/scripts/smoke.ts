/**
 * End-to-end smoke test against a running server. Walks the main flows the
 * way the app and website will, as an adult, a teen and a child, and checks
 * the safety rules hold.
 *
 *   API=http://localhost:4100 node scripts/smoke.ts
 *
 * Point it at a throwaway database: it creates accounts and content.
 */
const API = process.env.API ?? "http://localhost:4100";
const run = Date.now().toString(36);
let failures = 0;

type Res = { status: number; body: any };
async function call(method: string, path: string, opts: { token?: string; body?: unknown; device?: string } = {}): Promise<Res> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      "x-device-id": opts.device ?? `smoke${run}device0001`,
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

function check(label: string, ok: boolean, detail?: unknown) {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.log(`  ✖ ${label}`, detail === undefined ? "" : JSON.stringify(detail).slice(0, 300));
  }
}

async function register(name: string, birthYear: number, extra: Record<string, unknown> = {}) {
  const r = await call("POST", "/auth/register", {
    body: { email: `${name}.${run}@smoke.test`, password: "correct horse battery", handle: `${name}${run}`.slice(0, 24), displayName: name, birthYear, ...extra },
  });
  check(`register ${name}`, r.status === 201, r.body);
  return { token: r.body?.accessToken as string, user: r.body?.user };
}

const year = new Date().getFullYear();

console.log("accounts");
const ada = await register("ada", year - 30);
const ben = await register("ben", year - 25);
const teen = await register("tess", year - 15);
check("teen is private by default", teen.user?.isDiscoverable === false && teen.user?.ageGroup === "teens", teen.user);
const noParent = await call("POST", "/auth/register", {
  body: { email: `kid0.${run}@smoke.test`, password: "correct horse battery", handle: `kidz${run}`, displayName: "Kid", birthYear: year - 9 },
});
check("under-13 without a parent email is refused", noParent.status === 400, noParent.body);
const kid = await register("kim", year - 9, { parentEmail: `parent.${run}@smoke.test` });
check("kid is in the kids group, not yet approved", kid.user?.ageGroup === "kids" && kid.user?.parentApproved === false, kid.user);

console.log("posts and feed");
const post = await call("POST", "/posts", { token: ada.token, body: { body: "What is one thing culture taught you this week that you want to unlearn?", topic: "Culture" } });
check("create post", post.status === 201 && post.body.moderation?.status === "live", post.body);
const postId = post.body?.post?.id;
const contact = await call("POST", "/posts", { token: ben.token, body: { body: "message me on snapchat @benny_22 for more" } });
check("contact details are held for review", contact.status === 201 && contact.body.moderation?.status === "held", contact.body);
const follow = await call("POST", `/users/${ada.user.id}/follow`, { token: ben.token });
check("follow", follow.status === 204, follow.body);
const feed = await call("GET", "/feed?limit=10", { token: ben.token });
check("ranked feed includes the followed author's post with a reason", feed.status === 200 && feed.body.posts.some((p: any) => p.id === postId && p.reason), feed.body);
const guestFeed = await call("GET", "/feed?limit=5", { device: `guest${run}device00001` });
check("signed-out visitor gets a feed", guestFeed.status === 200 && Array.isArray(guestFeed.body.posts), guestFeed.body);
const heldInFeed = feed.body.posts?.some((p: any) => p.id === contact.body?.post?.id);
check("held post is not in anyone's feed", !heldInFeed);
const like = await call("POST", `/posts/${postId}/like`, { token: ben.token });
check("like", like.status === 204, like.body);
const reply = await call("POST", "/posts", { token: ben.token, body: { parentId: postId, body: "That I have to look a certain way to be worth listening to. Still working on that one, honestly." } });
check("reply", reply.status === 201, reply.body);
const events = await call("POST", "/feed/events", { token: ben.token, body: { events: [{ type: "view", postId, dwellMs: 6000 }, { type: "share", postId }] } });
check("events accepted", events.status === 202, events.body);
const react = await call("POST", `/posts/${postId}/reactions`, { token: ben.token, body: { type: "helped" } });
check("reaction", react.status === 204, react.body);
const less = await call("POST", `/posts/${postId}/feedback`, { token: teen.token, body: { signal: "less" } });
check("see less", less.status === 204, less.body);

console.log("feed controls");
const interests = await call("PUT", "/feed/interests", { token: teen.token, body: { topics: ["Identity", "Music"] } });
check("set interests", interests.status === 204, interests.body);
const off = await call("PATCH", "/feed/settings", { token: teen.token, body: { personalized: false } });
const settings = await call("GET", "/feed/settings", { token: teen.token });
check("turn personalisation off", off.status === 204 && settings.body.personalized === false && settings.body.interests.includes("identity"), settings.body);
const reset = await call("POST", "/feed/reset", { token: ben.token });
check("reset recommendations", reset.status === 204, reset.body);
const following = await call("GET", "/feed/following", { token: ben.token });
check("chronological following feed", following.status === 200 && following.body.posts.some((p: any) => p.id === postId), following.body);

console.log("notifications");
await new Promise((r) => setTimeout(r, 300));
const notes = await call("GET", "/notifications", { token: ada.token });
const types = (notes.body?.notifications ?? []).map((n: any) => n.type);
check("author hears about the like, reply, follow and reaction", ["like", "reply", "follow", "reaction"].every((t) => types.includes(t)), notes.body);
const prefs = await call("PATCH", "/notifications/preferences", { token: ada.token, body: { likes: false } });
check("notification preferences", prefs.status === 200 && prefs.body.likes === false, prefs.body);

console.log("forums");
const forum = await call("POST", "/forums", { token: ada.token, body: { name: `Parents talking screens ${run}`, description: "What our kids watch.", categoryId: "family", channels: ["general", "resources"] } });
check("create forum", forum.status === 201 && forum.body.forum.viewerRole === "owner" && forum.body.forum.channels.length === 2, forum.body);
const forumId = forum.body?.forum?.id;
const channelId = forum.body?.forum?.channels?.[0]?.id;
const notMember = await call("POST", `/forums/${forumId}/channels/${channelId}/messages`, { token: ben.token, body: { body: "hello" } });
check("must join to post", notMember.status === 403, notMember.body);
const join = await call("POST", `/forums/${forumId}/membership`, { token: ben.token });
const msg = await call("POST", `/forums/${forumId}/channels/${channelId}/messages`, { token: ben.token, body: { body: "Glad this exists. What age did you start talking about ads with your kids?" } });
check("join and post a message", join.status === 204 && msg.status === 201, msg.body);
const msgs = await call("GET", `/forums/${forumId}/channels/${channelId}/messages`, { token: ada.token });
check("read messages", msgs.status === 200 && msgs.body.messages.length === 1, msgs.body);
const invite = await call("POST", `/forums/${forumId}/invites`, { token: ada.token });
const inviteInfo = await call("GET", `/invites/${invite.body?.code}`, { token: teen.token });
const accept = await call("POST", `/invites/${invite.body?.code}/accept`, { token: teen.token });
check("invite link: create, open, accept", invite.status === 201 && inviteInfo.status === 200 && accept.body?.forumId === forumId, { invite: invite.body, info: inviteInfo.body, accept: accept.body });
const recommended = await call("GET", "/forums/recommended", { token: ben.token });
check("forum recommendations", recommended.status === 200 && Array.isArray(recommended.body.forums), recommended.body);

console.log("channels, creators, daily");
const channel = await call("POST", "/channels", { token: ada.token, body: { name: "Notice Everything", handle: `notice${run}`, description: "Short reflections.", color: "#C04000", kind: "movement" } });
check("create broadcast channel", channel.status === 201, channel.body);
const update = await call("POST", `/channels/${channel.body?.channel?.id}/updates`, { token: ada.token, body: { body: "This week: what is your feed teaching you?" } });
const notOwner = await call("POST", `/channels/${channel.body?.channel?.id}/updates`, { token: ben.token, body: { body: "hi" } });
check("post update; others cannot", update.status === 201 && notOwner.status === 403, { update: update.body, notOwner: notOwner.body });
const apply = await call("POST", "/creators/apply", { token: ben.token, body: { crafts: ["music"], tagline: "Songs about honest faith", links: [] } });
check("become a creator (automatic channel)", apply.status === 201 && apply.body.creator?.isNew === true, apply.body);
const teenLinks = await call("POST", "/creators/apply", { token: teen.token, body: { crafts: ["art"], links: [{ label: "site", url: "https://example.com" }] } });
check("under-18 creators cannot add outbound links", teenLinks.status === 400, teenLinks.body);
const q = await call("GET", "/daily/question", { token: ben.token });
const answer = await call("POST", "/daily/question/today/answers", { token: ben.token, body: { body: "That rest is earned, not given." } });
const again = await call("POST", "/daily/question/today/answers", { token: ben.token, body: { body: "again" } });
check("daily question: answer once", q.status === 200 && answer.status === 201 && again.status === 409, { q: q.body, answer: answer.body, again: again.body });

console.log("safety");
const report = await call("POST", "/reports", { token: ben.token, body: { targetType: "post", targetId: postId, reason: "Spam" } });
check("report", report.status === 201, report.body);
const ownReport = await call("POST", "/reports", { token: ada.token, body: { targetType: "post", targetId: postId, reason: "Spam" } });
check("cannot report yourself", ownReport.status === 400, ownReport.body);
const queue = await call("GET", "/reports/queue", { token: ben.token });
check("review queue is staff-only", queue.status === 403, queue.body);
const block = await call("POST", `/users/${ada.user.id}/block`, { token: teen.token });
const blocked = await call("GET", "/users/me/blocked", { token: teen.token });
check("block and list", block.status === 204 && blocked.body.members.length === 1, blocked.body);
const mute = await call("POST", "/users/me/muted-topics", { token: ben.token, body: { topic: "Politics" } });
const muted = await call("GET", "/users/me/muted-topics", { token: ben.token });
check("mute a topic", mute.status === 204 && muted.body.topics.includes("Politics"), muted.body);

console.log("kids");
const kidFeed = await call("GET", "/feed", { token: kid.token });
const kidPost = await call("POST", "/posts", { token: kid.token, body: { body: "hi" } });
check("kids cannot reach social endpoints", kidFeed.status === 403 && kidPost.status === 403, { kidFeed: kidFeed.body, kidPost: kidPost.body });
const kidToday = await call("GET", "/kids/today", { token: kid.token });
check("kids today waits for a grown-up", kidToday.status === 403 && kidToday.body?.error?.code === "parent_approval_pending", kidToday.body);
const adultKids = await call("GET", "/kids/today", { token: ada.token });
check("adults cannot enter the kids space", adultKids.status === 403, adultKids.body);

console.log("web sign-in");
const webHeaders = { "content-type": "application/json", origin: "http://localhost:3000" };
const noHeader = await fetch(`${API}/auth/web/login`, { method: "POST", headers: webHeaders, body: JSON.stringify({ email: `ada.${run}@smoke.test`, password: "correct horse battery" }) });
check("web sign-in needs the anti-forgery header", noHeader.status === 403);
const webLogin = await fetch(`${API}/auth/web/login`, {
  method: "POST",
  headers: { ...webHeaders, "x-forooms-web": "1" },
  body: JSON.stringify({ email: `ada.${run}@smoke.test`, password: "correct horse battery" }),
});
const webBody = await webLogin.json();
const cookie = webLogin.headers.get("set-cookie") ?? "";
check(
  "web sign-in: token in an httpOnly cookie, not in the body",
  webLogin.status === 200 && !("refreshToken" in webBody) && Boolean(webBody.accessToken) && /forooms_session=/.test(cookie) && /HttpOnly/i.test(cookie),
  { status: webLogin.status, cookie, keys: Object.keys(webBody) },
);
const sessionCookie = cookie.split(";")[0]!;
const webRefresh = await fetch(`${API}/auth/web/refresh`, { method: "POST", headers: { ...webHeaders, "x-forooms-web": "1", cookie: sessionCookie } });
const refreshed = await webRefresh.json();
const rotated = (webRefresh.headers.get("set-cookie") ?? "").split(";")[0]!;
check("web refresh rotates the cookie", webRefresh.status === 200 && Boolean(refreshed.accessToken) && rotated !== sessionCookie && rotated.startsWith("forooms_session="), refreshed);
const replay = await fetch(`${API}/auth/web/refresh`, { method: "POST", headers: { ...webHeaders, "x-forooms-web": "1", cookie: sessionCookie } });
check("an old (rotated) cookie is refused", replay.status === 401);
const badOrigin = await fetch(`${API}/auth/web/refresh`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", "x-forooms-web": "1", cookie: rotated } });
check("other websites are refused", badOrigin.status === 403);

console.log("age, uploads, webhooks");
const me = await call("GET", "/users/me", { token: ben.token });
check("profile carries role and needsAge", me.body?.user?.role === "member" && me.body?.user?.needsAge === false, me.body);
const ageAgain = await call("PUT", "/users/me/age", { token: ben.token, body: { birthYear: year - 40 } });
check("age can only be set once", ageAgain.status === 400, ageAgain.body);
const upload = await call("POST", "/media/uploads", { token: ben.token, body: { purpose: "photo", contentType: "image/jpeg", bytes: 120000 } });
check("photo upload: signed URL, or a clear 503 when storage isn't set up", upload.status === 201 ? /^https:/.test(upload.body.uploadUrl) : upload.status === 503, upload.body);
const tooBig = await call("POST", "/media/uploads", { token: ben.token, body: { purpose: "photo", contentType: "image/jpeg", bytes: 999999999 } });
check("oversized upload refused", tooBig.status === 400 || tooBig.status === 503, tooBig.body);
const video = await call("POST", "/media/videos", { token: ben.token, body: { bytes: 5000000 } });
check("video upload: Stream link, or a clear 503 when Stream isn't set up", video.status === 201 || video.status === 503, video.body);
const forgedStream = await fetch(`${API}/media/webhooks/stream`, { method: "POST", headers: { "content-type": "application/json", "webhook-signature": "time=1,sig1=00" }, body: JSON.stringify({ uid: "x", readyToStream: true }) });
check("forged Stream webhook refused", forgedStream.status === 401);
const forgedConsent = await fetch(`${API}/kids/consent/webhook`, { method: "POST", headers: { "content-type": "application/json", "x-consent-signature": "00" }, body: JSON.stringify({ reference: "a".repeat(30), decision: "approved" }) });
check("forged consent webhook refused", forgedConsent.status === 401);

console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
