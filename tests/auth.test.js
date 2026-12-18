import assert from "node:assert/strict";
import { test } from "node:test";
import { groupSecret, MESSAGES, readAnswer, recoveryText, safeQr, sessionFrom, signInRequest, START_AGAIN } from "../src/auth.js";

test("each step posts JSON to its own address, without cookies, a referrer or redirects", () => {
  const { url, init } = signInRequest("https://jobprepping.com", "password", { email: "a@b.co", password: "pw" });
  assert.equal(url, "https://jobprepping.com/api/staff/sign-in");
  assert.equal(init.method, "POST");
  assert.equal(init.credentials, "omit");
  assert.equal(init.referrerPolicy, "no-referrer");
  assert.equal(init.cache, "no-store");
  assert.equal(init.redirect, "error");
  assert.deepEqual(JSON.parse(init.body), { email: "a@b.co", password: "pw" });
  assert.equal(signInRequest("http://localhost:8000", "code", {}).url, "http://localhost:8000/api/staff/sign-in/code");
  assert.equal(signInRequest("http://localhost:8000", "setup", {}).url, "http://localhost:8000/api/staff/sign-in/setup");
});

test("the site's own words come through, tied to the field they are about", () => {
  assert.deepEqual(readAnswer(400, { error: "That email and password don't match a staff account.", code: "wrong_password" }), {
    code: "wrong_password",
    message: "That email and password don't match a staff account.",
    field: "password",
  });
  assert.equal(readAnswer(400, { error: "x", code: "wrong_code" }).field, "code");
  assert.equal(readAnswer(400, { error: "x", code: "email_unchecked" }).field, "email");
  assert.equal(readAnswer(429, { error: "Too many tries.", code: "too_many_attempts" }).field, null);
});

test("no answer, a closed staff API or an empty error get this app's own words", () => {
  assert.deepEqual(readAnswer(404, { error: "Not found." }), { code: "closed", message: MESSAGES.closed, field: null });
  assert.deepEqual(readAnswer(502, null), { code: "unreachable", message: MESSAGES.unreachable, field: null });
  assert.equal(readAnswer(400, { error: "", code: "x" }).message, MESSAGES.unreachable);
  assert.deepEqual(readAnswer(200, { step: "code", ticket: "t" }), { data: { step: "code", ticket: "t" } });
});

test("an old or used ticket starts the form again", () => {
  assert.ok(START_AGAIN.has("expired") && START_AGAIN.has("already_set_up"));
  assert.ok(!START_AGAIN.has("wrong_code"));
});

test("only an answer with a key, its end and its owner makes a session", () => {
  const staff = { email: "boss@example.com" };
  assert.deepEqual(sessionFrom({ key: "jpk_x", expiresAt: "2026-12-18T12:00:00Z", staff, extra: 1 }), { key: "jpk_x", expiresAt: "2026-12-18T12:00:00Z", staff });
  assert.equal(sessionFrom({ step: "code", ticket: "t" }), null);
  assert.equal(sessionFrom({ key: "", expiresAt: "x", staff }), null);
  assert.equal(sessionFrom(null), null);
});

test("the QR code is shown only as an SVG picture inside the answer", () => {
  assert.equal(safeQr("data:image/svg+xml;base64,PHN2Zz4="), "data:image/svg+xml;base64,PHN2Zz4=");
  assert.equal(safeQr("https://evil.example/qr.svg"), null);
  assert.equal(safeQr("data:text/html;base64,PHNjcmlwdD4="), null);
  assert.equal(safeQr("data:image/svg+xml,<svg onload=alert(1)>"), null);
  assert.equal(safeQr(undefined), null);
});

test("the setup key reads in groups of four", () => {
  assert.equal(groupSecret("JBSWY3DPEHPK3PXP"), "JBSW Y3DP EHPK 3PXP");
  assert.equal(groupSecret("ABCDE"), "ABCD E");
  assert.equal(groupSecret(""), "");
});

test("the recovery codes file names the account and the site", () => {
  assert.equal(recoveryText(["a1", "b2"], "boss@example.com", "jobprepping.com"), "JobPrepping admin recovery codes for boss@example.com (jobprepping.com)\nEach code signs you in once.\n\na1\nb2\n");
});
