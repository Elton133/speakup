import { Router, type Request } from "express";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { badRequest, conflict, forbidden, notFound } from "../../lib/errors.ts";
import { notify } from "../../lib/notify.ts";
import { OutreachEventModel, OutreachVolunteerModel } from "../../models/outreach.ts";
import { UserModel, ageOf, publicUser } from "../../models/user.ts";

/**
 * Outreach ("Beyond the walls").
 *
 *   GET    /outreach                       → { events }
 *   GET    /outreach/:id                   → { event }
 *   POST   /outreach/:id/volunteer { emergencyContactName, emergencyContactPhone, safeguardingAcknowledged: true } → 201 { status }
 *   DELETE /outreach/:id/volunteer         → 204
 *
 * Staff:
 *   POST   /outreach { ... }               → 201 { event }
 *   PATCH  /outreach/:id { ... }           → { event }
 *   GET    /outreach/:id/volunteers        → { volunteers }   (includes emergency contacts)
 *   POST   /outreach/:id/volunteers/:userId { status } → 204
 */
export const outreachRouter = Router();

function oid(value: unknown, label = "id") {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest(`Invalid ${label}.`);
  return new Types.ObjectId(value);
}

async function requireStaff(req: Request) {
  const user = await UserModel.findById(req.userId).select("role").lean();
  if (user?.role !== "moderator" && user?.role !== "admin") throw forbidden();
}

type EventRow = {
  _id: Types.ObjectId;
  title: string;
  summary: string;
  partnerName: string;
  publicLocation: string;
  startsAt: Date | null;
  capacity: number;
  volunteerCount: number;
  status: string;
  needs: string[];
  safeguardingNote: string;
  minAge: number;
};

async function serialize(events: EventRow[], viewerId?: string) {
  const mine = viewerId
    ? await OutreachVolunteerModel.find({ userId: viewerId, eventId: trusted({ $in: events.map((e) => e._id) }) }).select("eventId status").lean()
    : [];
  const statusOf = new Map(mine.map((m) => [String(m.eventId), m.status]));
  return events.map((e) => ({
    id: String(e._id),
    title: e.title,
    summary: e.summary,
    partnerName: e.partnerName,
    publicLocation: e.publicLocation,
    startsAt: e.startsAt ? e.startsAt.toISOString() : null,
    capacity: e.capacity,
    status: e.status,
    needs: e.needs,
    safeguardingNote: e.safeguardingNote,
    minAge: e.minAge,
    volunteerStatus: statusOf.get(String(e._id)) ?? null,
    volunteerCount: e.volunteerCount,
  }));
}

outreachRouter.get(
  "/",
  optionalAuth,
  handler(async (req, res) => {
    const events = await OutreachEventModel.find({ status: trusted({ $in: ["confirmed", "completed"] }) })
      .sort({ startsAt: 1 })
      .limit(100)
      .lean<EventRow[]>();
    res.json({ events: await serialize(events, req.userId) });
  }),
);

outreachRouter.get(
  "/:id",
  optionalAuth,
  handler(async (req, res) => {
    const event = await OutreachEventModel.findOne({ _id: oid(req.params.id), status: trusted({ $in: ["confirmed", "completed"] }) }).lean<EventRow>();
    if (!event) throw notFound("That event does not exist.");
    const [out] = await serialize([event], req.userId);
    res.json({ event: out });
  }),
);

outreachRouter.post(
  "/:id/volunteer",
  requireAuth,
  handler(async (req, res) => {
    const input = z
      .object({
        emergencyContactName: z.string().trim().min(2).max(80),
        emergencyContactPhone: z.string().trim().regex(/^[+\d][\d\s()-]{6,24}$/, "Enter a phone number."),
        safeguardingAcknowledged: z.literal(true),
      })
      .parse(req.body);
    const event = await OutreachEventModel.findOne({ _id: oid(req.params.id), status: "confirmed" });
    if (!event) throw notFound("That event isn't taking volunteers.");
    if (event.startsAt && event.startsAt < new Date()) throw badRequest("That event has already started.");
    const user = await UserModel.findById(req.userId).select("birthYear").lean();
    const age = user ? ageOf(user) : null;
    if (age === null || age < event.minAge) throw forbidden(`Volunteers for this event need to be ${event.minAge} or older.`);

    // Full events take a waitlist rather than refusing.
    const reserved = await OutreachEventModel.findOneAndUpdate(
      { _id: event._id, volunteerCount: trusted({ $lt: event.capacity }) },
      { $inc: { volunteerCount: 1 } },
    );
    try {
      await OutreachVolunteerModel.create({
        eventId: event._id,
        userId: req.userId,
        status: reserved ? "requested" : "waitlisted",
        emergencyContactName: input.emergencyContactName,
        emergencyContactPhone: input.emergencyContactPhone,
        safeguardingAcknowledgedAt: new Date(),
      });
    } catch (err) {
      if (reserved) await OutreachEventModel.updateOne({ _id: event._id }, { $inc: { volunteerCount: -1 } });
      if ((err as { code?: number }).code === 11000) throw conflict("You've already asked for a place.");
      throw err;
    }
    res.status(201).json({ status: reserved ? "requested" : "waitlisted" });
  }),
);

outreachRouter.delete(
  "/:id/volunteer",
  requireAuth,
  handler(async (req, res) => {
    const removed = await OutreachVolunteerModel.findOneAndDelete({ eventId: oid(req.params.id), userId: req.userId }).lean();
    if (removed && removed.status !== "waitlisted" && removed.status !== "declined") {
      await OutreachEventModel.updateOne({ _id: removed.eventId }, { $inc: { volunteerCount: -1 } });
    }
    res.status(204).end();
  }),
);

/* --------------------------------------------------------------- staff ---- */

const eventSchema = z.object({
  title: z.string().trim().min(3).max(100),
  summary: z.string().trim().max(1000).default(""),
  partnerName: z.string().trim().max(80).default(""),
  publicLocation: z.string().trim().max(120).default(""),
  startsAt: z.string().datetime().nullish(),
  capacity: z.number().int().min(1).max(1000).default(10),
  status: z.enum(["draft", "confirmed", "completed", "cancelled"]).default("draft"),
  needs: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  safeguardingNote: z.string().trim().max(1000).default(""),
  minAge: z.number().int().min(13).max(99).default(16),
});

outreachRouter.post(
  "/",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const input = eventSchema.parse(req.body);
    const event = await OutreachEventModel.create({ ...input, startsAt: input.startsAt ? new Date(input.startsAt) : null, createdBy: req.userId });
    const [out] = await serialize([event.toObject() as EventRow], req.userId);
    res.status(201).json({ event: out });
  }),
);

outreachRouter.patch(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const input = eventSchema.partial().parse(req.body);
    const set: Record<string, unknown> = { ...input };
    if (input.startsAt !== undefined) set.startsAt = input.startsAt ? new Date(input.startsAt) : null;
    const event = await OutreachEventModel.findByIdAndUpdate(oid(req.params.id), { $set: set }, { returnDocument: "after" }).lean<EventRow>();
    if (!event) throw notFound();
    const [out] = await serialize([event], req.userId);
    res.json({ event: out });
  }),
);

outreachRouter.get(
  "/:id/volunteers",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const rows = await OutreachVolunteerModel.find({ eventId: oid(req.params.id) }).sort({ createdAt: 1 }).lean();
    const users = await UserModel.find({ _id: trusted({ $in: rows.map((r) => r.userId) }) });
    const byId = new Map(users.map((u) => [String(u._id), u]));
    res.json({
      volunteers: rows.map((r) => {
        const u = byId.get(String(r.userId));
        return {
          user: u ? publicUser(u) : null,
          age: u ? ageOf(u) : null,
          status: r.status,
          emergencyContactName: r.emergencyContactName,
          emergencyContactPhone: r.emergencyContactPhone,
          requestedAt: r.createdAt.toISOString(),
        };
      }),
    });
  }),
);

outreachRouter.post(
  "/:id/volunteers/:userId",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const { status } = z.object({ status: z.enum(["confirmed", "waitlisted", "attended", "declined"]) }).parse(req.body);
    const eventId = oid(req.params.id);
    const userId = oid(req.params.userId, "user id");
    const before = await OutreachVolunteerModel.findOneAndUpdate({ eventId, userId }, { $set: { status } }).lean();
    if (!before) throw notFound();
    const held = (s: string) => s === "requested" || s === "confirmed" || s === "attended";
    if (held(before.status) !== held(status)) {
      await OutreachEventModel.updateOne({ _id: eventId }, { $inc: { volunteerCount: held(status) ? 1 : -1 } });
    }
    if (status === "confirmed") void notify({ userId, type: "system", text: "Your place at an outreach event is confirmed." });
    res.status(204).end();
  }),
);
