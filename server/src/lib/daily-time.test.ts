import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyDueDate, localClock } from "./daily-time.ts";

const at = (iso: string) => new Date(iso);

test("Accra is the default and is UTC+0", () => {
  assert.equal(dailyDueDate(at("2027-01-01T08:59:00Z")), null);
  assert.equal(dailyDueDate(at("2027-01-01T09:00:00Z")), "2027-01-01");
  assert.equal(dailyDueDate(at("2027-01-01T11:59:00Z"), ""), "2027-01-01");
  assert.equal(dailyDueDate(at("2027-01-01T12:00:00Z"), null), null);
});

test("uses the person's time zone", () => {
  // 09:30 in Lagos (UTC+1) is 08:30 UTC.
  assert.equal(dailyDueDate(at("2027-01-01T08:30:00Z"), "Africa/Lagos"), "2027-01-01");
  assert.equal(dailyDueDate(at("2027-01-01T09:30:00Z"), "America/New_York"), null);
  // 09:30 in New York (UTC-5 in January) is 14:30 UTC.
  assert.equal(dailyDueDate(at("2027-01-01T14:30:00Z"), "America/New_York"), "2027-01-01");
});

test("the local date can differ from the UTC date", () => {
  // 09:15 on 2 Jan in Auckland (UTC+13 in summer) is 20:15 on 1 Jan UTC.
  assert.equal(dailyDueDate(at("2027-01-01T20:15:00Z"), "Pacific/Auckland"), "2027-01-02");
});

test("a bad time zone falls back to Accra instead of throwing", () => {
  assert.deepEqual(localClock(at("2027-01-01T09:05:00Z"), "Not/AZone"), { date: "2027-01-01", hour: 9 });
  assert.equal(dailyDueDate(at("2027-01-01T10:00:00Z"), "Not/AZone"), "2027-01-01");
});
