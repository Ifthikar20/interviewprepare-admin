import assert from "node:assert/strict";
import { test } from "node:test";
import * as f from "../src/format.js";

test("numbers", () => {
  assert.equal(f.num(1284), "1,284");
  assert.equal(f.num(null), null);
  assert.equal(f.compact(9999), "9,999");
  assert.equal(f.compact(12900), "12.9K");
  assert.equal(f.signed(5), "+5");
  assert.equal(f.signed(-2), "-2");
  assert.equal(f.plural(1, "sign-in"), "1 sign-in");
  assert.equal(f.plural(3, "sign-in"), "3 sign-ins");
});

test("money", () => {
  assert.equal(f.usd(0.42), "$0.42");
  assert.equal(f.usd(0.004), "<$0.01");
  assert.equal(f.usd(0), "$0.00");
  assert.equal(f.cents(1500), "$15.00");
});

test("lengths and ages", () => {
  assert.equal(f.duration(42), "42 s");
  assert.equal(f.duration(30 * 60), "30 min");
  assert.equal(f.duration(90 * 60), "1 h 30 min");
  assert.equal(f.duration(120 * 60), "2 h");
  assert.equal(f.secsAgo(18), "18 s ago");
  const now = Date.parse("2026-12-17T12:00:00Z");
  assert.equal(f.ago("2026-12-17T11:59:50Z", now), "just now");
  assert.equal(f.ago("2026-12-17T11:30:00Z", now), "30 min ago");
  assert.equal(f.ago(null, now), null);
});

test("days are labelled as the calendar day the API sent", () => {
  assert.equal(f.dayLabel("2026-12-17"), "Dec 17");
  assert.equal(f.dayLong("2026-12-17"), "Thu, Dec 17, 2026");
});

test("dates show in the chosen time zone", () => {
  f.setZone("America/Chicago");
  assert.equal(f.dateOnly("2026-12-18T03:00:00Z"), "Dec 17, 2026");
  f.setZone("UTC");
  assert.equal(f.dateOnly("2026-12-18T03:00:00Z"), "Dec 18, 2026");
  f.setZone("America/Chicago");
});

test("the API's words read as sentences", () => {
  assert.equal(f.words("grading_failed"), "Grading failed");
  assert.equal(f.words(""), null);
});
