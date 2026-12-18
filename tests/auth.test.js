import assert from "node:assert/strict";
import { test } from "node:test";
import { base64url, beginSignIn, challengeFor, checkCallback, readCallback, redirectUri } from "../src/auth.js";

test("base64url has no padding and uses the URL-safe letters", () => {
  assert.equal(base64url(new Uint8Array([251, 255, 191])), "-_-_");
  assert.equal(base64url(new Uint8Array([102, 111])), "Zm8");
});

test("the code challenge matches RFC 7636's own example", async () => {
  assert.equal(await challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
});

test("the way back is this page without its query or hash", () => {
  assert.equal(redirectUri(new URL("https://admin.example.com/app/?code=x#/accounts")), "https://admin.example.com/app/");
});

test("a new sign-in asks for S256 and keeps the verifier out of the address", async () => {
  const { url, pending } = await beginSignIn("https://jobprepping.com", new URL("http://localhost:5180/"), "#/system");
  const u = new URL(url);
  assert.equal(u.origin + u.pathname, "https://jobprepping.com/api/staff/authorize");
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.equal(u.searchParams.get("redirect_uri"), "http://localhost:5180/");
  assert.equal(u.searchParams.get("state"), pending.state);
  assert.equal(u.searchParams.get("code_challenge"), await challengeFor(pending.verifier));
  assert.ok(!url.includes(pending.verifier));
  assert.ok(pending.verifier.length >= 43 && pending.state.length >= 32);
  assert.equal(pending.returnTo, "#/system");
});

test("an address without a code or an error isn't a sign-in coming back", () => {
  assert.equal(readCallback("?foo=1"), null);
  assert.deepEqual(readCallback("?code=abc&state=xyz"), { code: "abc", error: null, state: "xyz" });
  assert.deepEqual(readCallback("?error=not_staff&state=xyz"), { code: null, error: "not_staff", state: "xyz" });
});

test("the callback must carry this tab's state, within 15 minutes", () => {
  const pending = { state: "s1", verifier: "v", at: 1_000_000 };
  assert.equal(checkCallback({ code: "c", state: "s1" }, pending, 1_000_000 + 60_000), null);
  assert.equal(checkCallback({ code: "c", state: "other" }, pending, 1_000_000), "state");
  assert.equal(checkCallback({ code: "c", state: null }, pending, 1_000_000), "state");
  assert.equal(checkCallback({ code: "c", state: "s1" }, null, 1_000_000), "state");
  assert.equal(checkCallback({ code: "c", state: "s1" }, pending, 1_000_000 + 16 * 60_000), "state");
});

test("errors from the site keep their meaning; unknown ones become invalid_request", () => {
  const pending = { state: "s1", verifier: "v", at: Date.now() };
  assert.equal(checkCallback({ error: "not_staff", state: "s1" }, pending), "not_staff");
  assert.equal(checkCallback({ error: "mfa_missing", state: "s1" }, pending), "mfa_missing");
  assert.equal(checkCallback({ error: "constructor", state: "s1" }, pending), "invalid_request");
  assert.equal(checkCallback({ code: null, state: "s1" }, pending), "invalid_request");
});
