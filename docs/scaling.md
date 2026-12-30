# Running Forooms on more than one server

How to go from one API server to several, and how to use a second machine
(an Oracle Cloud server) alongside Render. Written December 2026, after the
first load test.

## Where we are

| Piece | Runs on | Shared by every API copy? |
|---|---|---|
| API (Express + Socket.IO), `server/` | Render, one instance | n/a |
| Database | MongoDB Atlas | yes |
| Photos, videos, voice notes | Cloudflare R2 (files go phone → R2 directly) | yes |
| Live audio | LiveKit Cloud | yes |
| Redis (rate limits, sockets, presence, jobs) | whatever `REDIS_URL` points at | yes, when set |

**Load test (Dec 2026, one instance, 5,000 posts, 500 users):** most endpoints
answer in 10–60 ms at 450–2,500 requests a second. The slowest is the For You
feed: about 144 a second, and about 1.4 s each when 200 people open Home at the
same moment (after a push to everyone, say). That burst is the first thing more
servers fix.

## Is the API ready for several copies?

Yes, as long as **`REDIS_URL` is set**. Without it, each copy keeps its own
counts and they disagree. With it:

- **Real-time messages** (chats, rooms, typing) go through the Socket.IO Redis
  adapter (`lib/realtime.ts`), so a message sent to one copy reaches people
  connected to another.
- **Presence and typing** ("3 talking now") live in Redis (`lib/presence.ts`).
- **Rate limits** are counted in Redis (`lib/rate-limit.ts`), so ten copies don't
  allow ten times the limit.
- **Background jobs** (notifications, video processing) go through a BullMQ queue
  in Redis (`lib/jobs.ts`); any copy can pick a job up, and each job runs once.
- **Feed sessions, logins, everything else** are in MongoDB.
- **No sticky sessions needed.** The app and the website connect to
  `/realtime` with websockets only (`transports: ["websocket"]`), so a load
  balancer can send each connection anywhere.

Small things to know:

- The "trending heat" re-base in `index.ts` runs every 5 minutes on every copy.
  It's the same update run twice, so it's harmless; if there are many copies,
  move it into a BullMQ repeatable job so it runs once.
- `middleware/kids-guard.ts` caches each person's age group for 5 minutes per
  copy. A birthday change can take up to 5 minutes to reach every copy.

## Every copy must share

1. **The same `MONGO_URL`.** In Atlas, add each server's outgoing IP to the
   network access list (Render lists its outbound IPs in the service settings;
   an Oracle server has a fixed public IP).
2. **The same `REDIS_URL`.** Use a managed Redis (Upstash or Redis Cloud both
   have free tiers) rather than Redis on one of the servers: if that server goes
   down, every copy loses Redis with it.
3. **The same secrets**: every token-signing secret (JWT), `LIVEKIT_*`, `S3_*`,
   `MEDIA_PUBLIC_URL`, `RESEND_API_KEY`, `ANTHROPIC_API_KEY`, push keys, and so on.
   If the JWT secrets differ, people are signed out whenever they land on the
   other copy.
4. **The same code version.** Deploy every copy together. Database changes must
   work with both the old and the new code for the few minutes a deploy takes.
5. **`NODE_ENV=production`**, so the server trusts the load balancer's
   `X-Forwarded-For` header and rate-limits the real client, not the balancer.

## Option A (recommended first): more copies on Render

Simplest, because Render does the load balancing.

1. Make sure `REDIS_URL` is set on the service.
2. In the Render service, raise **Instances** (a paid plan; scaling needs at
   least Starter) or turn on **autoscaling** with a CPU target around 70%.
3. Render spreads requests and websocket connections across the instances. No
   code changes.

## Option B: Render and an Oracle server together

Yes, the two can run at the same time. There are two ways to use the Oracle
server, and the first is the better start.

### B1 (start here): Oracle runs LiveKit, Render runs the API

Live audio is the only part of Forooms that sends a lot of data, and Oracle's
free tier includes 10 TB of outbound data a month. Moving LiveKit there takes
the most expensive thing off LiveKit Cloud's free cap. Nothing else changes.

1. Create the server: Ubuntu 24.04 on an Ampere A1 (ARM) shape, ideally 4 cores
   and 24 GB. In a busy region, if it says "out of capacity", try another
   availability domain or try again later.
2. Point a domain at it: `live.forooms.co` → the server's public IP (an A record,
   **DNS only** if the domain is on Cloudflare; LiveKit needs direct UDP).
3. Open the ports in **both** places: the VCN security list in the Oracle
   console, *and* the server's own firewall (Oracle's Ubuntu images block
   everything by default):
   - TCP 80 and 443 (TLS and the websocket)
   - TCP 7881 (WebRTC over TCP, for networks that block UDP)
   - UDP 50000–60000 (the audio itself)
   - UDP 3478 if TURN is turned on
4. Generate the setup with LiveKit's tool, which writes a Docker Compose file,
   a `livekit.yaml` with a fresh API key and secret, and Caddy for HTTPS:
   `docker run --rm -it -v $PWD:/output livekit/generate`.
5. Start it with `docker compose up -d`, then check
   `https://live.forooms.co` responds.
6. On Render, change three settings and redeploy:
   `LIVEKIT_URL=wss://live.forooms.co`, plus the new `LIVEKIT_API_KEY` and
   `LIVEKIT_API_SECRET`. The app needs no update; the server hands out the URL.
7. Test with two phones: start a live on one, join from the other.

Live rooms that are already running when you switch end, because they were on
the old server. Switch at a quiet time.

### B2 (later): the API on both Render and Oracle

Useful once Render alone isn't enough, or to keep the app up if one provider
has an outage.

1. **Run the API on Oracle.** Node 24, the `server/` folder, the same
   environment variables as Render (everything in "Every copy must share"
   above). Run it with a process manager (pm2 or a systemd service) or Docker,
   behind Caddy for HTTPS, as `api2.forooms.co` for testing.
2. **Put a load balancer in front of both.** Render doesn't give a fixed IP, so
   plain DNS round-robin can't include it. Options:
   - **Cloudflare Load Balancing** (a paid add-on, about $5 a month). `api.forooms.co`
     → a pool of Render's URL and the Oracle server, with health checks on
     `/health`, so a copy that goes down stops getting traffic. This needs
     forooms.co's DNS on Cloudflare (see the R2 notes).
   - **Caddy on the Oracle server as the balancer.** Free, and it can send part of
     the traffic to Render's URL. But if the Oracle server goes down, so does
     everything, so it's a step down in reliability from Render alone.
3. **Put both copies in the same region as the database.** Every request talks
   to MongoDB several times; a copy far from the database is slower than one
   copy close to it. Atlas's region is in the Atlas dashboard; pick the Oracle
   region nearest it.
4. **Deploy both together**, for example with a GitHub Action that deploys
   Render and SSHes into the Oracle server to pull, install and restart.
5. **Check:**
   - Sign in, then send a chat message. Someone connected to the other copy
     should see it live; if not, `REDIS_URL` isn't shared.
   - Hit a rate limit from one phone. It should apply on both copies.
   - Stop one copy. The balancer should move everyone to the other within a
     health-check interval.

## Make the feed cheaper before adding servers

The feed is the most expensive request, and every copy has to do that work.
Cheaper options, roughly in order:

1. **Reuse a fresh session.** If someone opened Home less than a minute ago,
   serve the session already built instead of building a new one.
2. **Build the feed off the request path.** A BullMQ job builds the next session
   in the background after someone opens the app, so Home is ready next time.
3. **Read from an Atlas secondary.** For feed candidates (Atlas M10 and up), so
   reads don't compete with writes.

## Rough order of steps as Forooms grows

1. Set `REDIS_URL` on Render (free managed Redis is enough to start).
2. Move LiveKit to the Oracle server (B1).
3. Raise Render to 2 instances, or turn on autoscaling.
4. Reuse fresh feed sessions (above).
5. Add the API on Oracle behind Cloudflare Load Balancing (B2), if one provider
   isn't enough or you want it as a backup.
