import assert from "node:assert/strict";
import { test } from "node:test";
import { labelIndexes, niceScale } from "../src/charts.js";
import { normaliseBase } from "../src/config.js";
import { href, paramsObject, parseRoute } from "../src/router.js";

test("routes come from the hash", () => {
  const r = parseRoute("#/accounts/abc?q=ana&filter=test");
  assert.deepEqual(r.parts, ["accounts", "abc"]);
  assert.deepEqual(paramsObject(r.params), { q: "ana", filter: "test" });
  assert.deepEqual(parseRoute("").parts, []);
});

test("links leave out empty values and encode the path", () => {
  assert.equal(href("accounts", { q: "ana", page: "", problems: false, filter: null }), "#/accounts?q=ana");
  assert.equal(href("accounts/a b"), "#/accounts/a%20b");
  assert.equal(href(""), "#/");
});

test("the site address must be https, or http on this computer", () => {
  assert.equal(normaliseBase("https://jobprepping.com/some/path"), "https://jobprepping.com");
  assert.equal(normaliseBase("http://localhost:8000"), "http://localhost:8000");
  assert.equal(normaliseBase("http://127.0.0.1:8000/"), "http://127.0.0.1:8000");
  assert.throws(() => normaliseBase("http://jobprepping.com"));
  assert.throws(() => normaliseBase("javascript:alert(1)"));
  assert.throws(() => normaliseBase("not a url"));
});

test("axis ticks are round and reach past the top value", () => {
  assert.deepEqual(niceScale(5), { max: 6, ticks: [0, 2, 4, 6] });
  assert.deepEqual(niceScale(0), { max: 4, ticks: [0, 1, 2, 3, 4] });
  const money = niceScale(0.9, { integer: false });
  assert.equal(money.max, 1);
  assert.deepEqual(money.ticks, [0, 0.25, 0.5, 0.75, 1]);
  const big = niceScale(1810);
  assert.ok(big.max >= 1810 && big.ticks.length <= 6);
});

test("date labels never crowd the last day", () => {
  assert.deepEqual(labelIndexes(14, 8), [0, 2, 4, 6, 8, 10, 13]);
  assert.deepEqual(labelIndexes(30, 7), [0, 5, 10, 15, 20, 29]);
  assert.deepEqual(labelIndexes(7, 8), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(labelIndexes(1, 5), [0]);
  assert.deepEqual(labelIndexes(0, 5), []);
  for (const [n, room] of [[14, 8], [30, 7], [90, 9], [365, 12]]) {
    const idx = labelIndexes(n, room);
    assert.equal(idx[0], 0);
    assert.equal(idx[idx.length - 1], n - 1);
    assert.ok(idx.length <= Math.max(2, room));
  }
});
