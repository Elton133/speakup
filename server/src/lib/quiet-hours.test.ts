import { test } from "node:test";
import assert from "node:assert/strict";
import { inQuietHours } from "./quiet-hours.ts";

const at = (iso: string) => new Date(iso);

test("off or missing is never quiet", () => {
  assert.equal(inQuietHours(null, at("2027-01-01T23:00:00Z")), false);
  assert.equal(inQuietHours({ on: false, start: "22:00", end: "07:00", tz: "UTC" }, at("2027-01-01T23:00:00Z")), false);
});

test("a window across midnight wraps", () => {
  const q = { on: true, start: "22:00", end: "07:00", tz: "UTC" };
  assert.equal(inQuietHours(q, at("2027-01-01T23:30:00Z")), true);
  assert.equal(inQuietHours(q, at("2027-01-01T03:00:00Z")), true);
  assert.equal(inQuietHours(q, at("2027-01-01T07:00:00Z")), false);
  assert.equal(inQuietHours(q, at("2027-01-01T21:59:00Z")), false);
  assert.equal(inQuietHours(q, at("2027-01-01T12:00:00Z")), false);
});

test("a same-day window", () => {
  const q = { on: true, start: "13:00", end: "15:00", tz: "UTC" };
  assert.equal(inQuietHours(q, at("2027-01-01T14:00:00Z")), true);
  assert.equal(inQuietHours(q, at("2027-01-01T15:00:00Z")), false);
});

test("uses the person's time zone", () => {
  // 21:30 UTC is 22:30 in Lagos (UTC+1): quiet there, not in Accra (UTC+0).
  const night = at("2027-01-01T21:30:00Z");
  assert.equal(inQuietHours({ on: true, start: "22:00", end: "07:00", tz: "Africa/Lagos" }, night), true);
  assert.equal(inQuietHours({ on: true, start: "22:00", end: "07:00", tz: "Africa/Accra" }, night), false);
});

test("a bad time zone falls back to UTC; bad times are never quiet", () => {
  assert.equal(inQuietHours({ on: true, start: "22:00", end: "07:00", tz: "Not/AZone" }, at("2027-01-01T23:00:00Z")), true);
  assert.equal(inQuietHours({ on: true, start: "late", end: "07:00", tz: "UTC" }, at("2027-01-01T23:00:00Z")), false);
});
