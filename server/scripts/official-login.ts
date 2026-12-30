/**
 * Gives the official @forooms account a password, so the team can sign in as
 * it (handle "forooms") in the app and on the website. Prints the new
 * password ONCE, in your terminal: store it in your password manager.
 * Running it again makes a new password and signs the account out everywhere.
 *
 *   node --env-file=.env scripts/official-login.ts      (locally, against MONGO_URL)
 *   node scripts/official-login.ts                      (Render shell: env is already set)
 *
 * It also fills in the account's profile (bio, photo, card…) if anything is empty.
 */
import { randomBytes } from "node:crypto";
import dns from "node:dns";
import mongoose from "mongoose";
import { teamAccount } from "../src/lib/welcome.ts";
import { hashPassword } from "../src/lib/password.ts";
import { revokeAllSessions } from "../src/lib/tokens.ts";

/** Same as seed-content.ts: falls back to public DNS for mongodb+srv:// addresses. */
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

const team = await teamAccount();
// Long and random: letters, digits, - and _ (easy to paste, nothing to escape).
const password = randomBytes(18).toString("base64url");
team.passwordHash = await hashPassword(password);
await team.save();
await revokeAllSessions(String(team._id));

console.log("");
console.log("The official account is ready to sign in to:");
console.log(`  username:  ${team.handle}`);
console.log(`  password:  ${password}`);
console.log("");
console.log("Save the password now; it isn't stored anywhere you can read it back.");
await mongoose.disconnect();
