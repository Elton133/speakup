/**
 * Checks the live layer end to end: two people, one forum channel. One is
 * connected over Socket.IO; the other posts over HTTP; the first must receive
 * the message and see the presence count.
 *
 *   API=http://localhost:4100 node scripts/realtime-check.ts
 */
import { io } from "socket.io-client";

const API = process.env.API ?? "http://localhost:4100";
const run = Date.now().toString(36);
const year = new Date().getFullYear();

async function call(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
async function register(name: string) {
  const r = await call("POST", "/auth/register", undefined, {
    email: `${name}.${run}@rt.test`, password: "correct horse battery", handle: `${name}${run}`.slice(0, 24), displayName: name, birthYear: year - 30,
  });
  return r.body.accessToken as string;
}

const listener = await register("lia");
const speaker = await register("sam");
const forum = (await call("POST", "/forums", listener, { name: `Live test ${run}`, categoryId: "technology" })).body.forum;
await call("POST", `/forums/${forum.id}/membership`, speaker);
const room = `channel:${forum.id}:${forum.channels[0].id}`;

const socket = io(API, { path: "/realtime", auth: { token: listener }, transports: ["websocket"] });
const rejected = io(API, { path: "/realtime", auth: { token: "nope" }, transports: ["websocket"] });

const result = await new Promise<string>((resolve) => {
  const timer = setTimeout(() => resolve("timeout: no message received"), 5000);
  rejected.on("connect_error", () => console.log("  ✔ bad token is refused"));
  rejected.on("connect", () => console.log("  ✖ bad token connected"));
  socket.on("connect_error", (e) => resolve(`connect error: ${e.message}`));
  socket.on("connect", () => {
    socket.emit("join", { room }, async (ok: boolean) => {
      console.log(ok ? "  ✔ joined the channel room" : "  ✖ join refused");
      await call("POST", `/forums/${forum.id}/channels/${forum.channels[0].id}/messages`, speaker, { body: "Hello from the other side of the socket." });
    });
  });
  socket.on("presence", (p) => console.log(`  ✔ presence update: ${p.count} here`));
  socket.on("message", (m) => {
    clearTimeout(timer);
    resolve(m.body === "Hello from the other side of the socket." ? "ok" : `unexpected message ${JSON.stringify(m)}`);
  });
});
console.log(result === "ok" ? "  ✔ message delivered live" : `  ✖ ${result}`);
socket.close();
rejected.close();
process.exit(result === "ok" ? 0 : 1);
