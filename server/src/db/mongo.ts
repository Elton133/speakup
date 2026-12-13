import dns from "node:dns";
import mongoose from "mongoose";
import { env } from "../config/env.ts";
import { migrateForumCategories } from "../models/forum.ts";

export async function connectMongo() {
  // Some home and office routers can't answer the DNS SRV lookups that
  // mongodb+srv:// connection strings need. DNS_SERVERS (e.g. "1.1.1.1,8.8.8.8")
  // points this process's lookups at resolvers that can. Hosting providers
  // don't need it.
  if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(",").map((s) => s.trim()).filter(Boolean));
  mongoose.set("strictQuery", true);
  // Defuses query-selector injection: a request body smuggling `{ $gt: "" }`
  // into a filter value gets wrapped in `$eq` and compared literally instead of
  // running as an operator. Every route validates with zod first, so this is
  // the second line of defence for the day a route forgets to.
  //
  // On in EVERY environment, deliberately. It was previously dev-only, which is
  // exactly backwards: production ran unprotected while development broke on
  // legitimate queries. Query semantics must not differ between environments.
  //
  // The cost: an operator WE mean to run has to be marked `mongoose.trusted()`,
  // or it gets wrapped too and throws a cast error. That is the intended
  // trade — an unmarked operator fails loudly, an unguarded filter fails
  // silently and lets someone else write the query.
  mongoose.set("sanitizeFilter", true);
  await mongoose.connect(env.MONGO_URL, {
    serverSelectionTimeoutMS: 5_000,
    maxPoolSize: 20,
  });
  // Development: make the indexes match the schemas exactly (drops stale ones).
  // Production: only create what's missing — never drop. Unique indexes
  // (handles, emails, one-like-per-person...) are what keep data correct, so
  // the server must not run without them. createIndexes is a no-op when they
  // already exist.
  if (env.NODE_ENV !== "production") await mongoose.syncIndexes();
  else await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  await migrateForumCategories();
  return mongoose.connection;
}

export async function disconnectMongo() {
  await mongoose.disconnect();
}
