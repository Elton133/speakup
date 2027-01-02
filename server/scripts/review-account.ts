/**
 * Makes (or refreshes) the account App Store and Google Play reviewers sign in
 * with: username "appreview". Prints the password ONCE, in your terminal: put it
 * in App Store Connect → App Review Information, and in your password manager.
 *
 *   node --env-file=.env scripts/review-account.ts      (locally, against MONGO_URL)
 *   node scripts/review-account.ts                      (Render shell: env is already set)
 *
 * Running it again keeps the account and its chats but makes a NEW password and
 * signs it out everywhere, so update App Store Connect after every run.
 *
 * The account is an adult that has done the first-run steps, so signing in goes
 * straight to Home. It's kept out of search and "make friends", and its address
 * can't receive mail, so nobody can reset the password from the app.
 */
import { randomBytes } from "node:crypto";
import dns from "node:dns";
import mongoose from "mongoose";
import { UserModel } from "../src/models/user.ts";
import { FollowModel } from "../src/models/follow.ts";
import { teamAccount, welcomeNewMember } from "../src/lib/welcome.ts";
import { hashPassword } from "../src/lib/password.ts";
import { revokeAllSessions } from "../src/lib/tokens.ts";

const HANDLE = "appreview";
const EMAIL = "appreview@forooms.invalid";

/** Same as official-login.ts: falls back to public DNS for mongodb+srv:// addresses. */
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

let user = await UserModel.findOne({ email: EMAIL });
const isNew = !user;
if (!user) {
  // Someone else holding the handle would make the reviewer sign in as them.
  const clash = await UserModel.findOne({ handle: HANDLE }).lean();
  if (clash) {
    console.error(`@${HANDLE} already belongs to another account; nothing changed.`);
    await mongoose.disconnect();
    process.exit(1);
  }
  user = await UserModel.create({
    email: EMAIL,
    handle: HANDLE,
    handleDisplay: HANDLE,
    displayName: "App Review",
    bio: "the account app reviewers use to try forooms.",
    birthYear: 1990,
    isDiscoverable: false,
    onboardedAt: new Date(),
  });
}

// Undo anything that would stop a reviewer getting in or seeing the full app.
user.deletedAt = null;
user.birthYear ??= 1990;
user.onboardedAt ??= new Date();
user.isDiscoverable = false;

// Long and random: letters, digits, - and _ (easy to paste, nothing to escape).
const password = randomBytes(18).toString("base64url");
user.passwordHash = await hashPassword(password);
await user.save();
await revokeAllSessions(String(user._id));

// A first follow and the hello from @forooms, so Home and chats aren't empty.
if (isNew) {
  await welcomeNewMember(user);
  // welcomeNewMember starts the follow without waiting; make sure it lands before we disconnect.
  const team = await teamAccount();
  await FollowModel.updateOne(
    { followerId: user._id, followeeId: team._id },
    { $setOnInsert: { followerId: user._id, followeeId: team._id } },
    { upsert: true },
  );
}

if (user.standing?.state && user.standing.state !== "good") {
  console.warn(`Note: this account's standing is "${user.standing.state}"; reviewers may hit limits. Clear it in the team tools.`);
}

console.log("");
console.log(isNew ? "The review account is ready:" : "The review account has a new password:");
console.log(`  username:  ${HANDLE}`);
console.log(`  password:  ${password}`);
console.log("");
console.log("Put these in App Store Connect → App Review Information → Sign-in required.");
console.log("Save the password now; it isn't stored anywhere you can read it back.");
await mongoose.disconnect();
