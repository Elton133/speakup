/**
 * Gives an account a staff role, or takes it away. Staff roles are never set
 * through the API on purpose: only someone with database access can do it.
 *
 *   node --env-file=.env scripts/set-role.ts you@example.com admin
 *   node --env-file=.env scripts/set-role.ts you@example.com moderator
 *   node --env-file=.env scripts/set-role.ts you@example.com member    (removes staff access)
 *
 * The account must already exist: sign up on forooms.co first. It uses
 * MONGO_URL from .env, so point that at the database you mean to change.
 *
 * Works on networks that can't resolve mongodb+srv:// (see connect()).
 */
import dns from "node:dns";
import mongoose from "mongoose";
import { UserModel } from "../src/models/user.ts";

const ROLES = ["admin", "moderator", "member"] as const;
const [email, role] = process.argv.slice(2);
if (!email || !ROLES.includes(role as (typeof ROLES)[number])) {
  console.log("Usage: node --env-file=.env scripts/set-role.ts <email> <admin|moderator|member>");
  process.exit(1);
}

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

const user = await UserModel.findOneAndUpdate(
  { email: email.trim().toLowerCase(), deletedAt: null },
  { $set: { role } },
  { returnDocument: "after" },
);
if (!user) {
  console.log(`No account with that email in "${mongoose.connection.name}". Sign up first, then run this again.`);
  process.exitCode = 1;
} else {
  console.log(
    user.role === "member"
      ? `${user.displayName} (@${user.handle}) is now a member, with no staff access.`
      : `${user.displayName} (@${user.handle}) is now: ${user.role}. Reload the website and open /admin.`,
  );
}
await mongoose.disconnect();
