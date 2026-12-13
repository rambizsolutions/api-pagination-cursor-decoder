"use strict";
var assert = require("assert");
var Logic = require("../assets/logic.js");

var checks = 0;
function eq(actual, expected, msg) {
  assert.strictEqual(actual, expected, msg);
  checks++;
}
function ok(cond, msg) {
  assert.ok(cond, msg);
  checks++;
}

// --- detection: plain JSON ---
var j = Logic.detect('{"offset":20,"ts":1700000000}');
eq(j.kind, "json", "plain JSON detected");
eq(j.payload.offset, 20, "JSON payload parsed");

// --- detection: base64 (standard alphabet, contains + or / or neither) ---
var stdToken = Logic.encode({ offset: 20, ts: 1700000000 }, "std");
var d1 = Logic.detect(stdToken);
eq(d1.kind, "base64", "standard base64 detected");
eq(d1.alphabet, "std", "standard alphabet reported");
eq(d1.payload.offset, 20, "base64 payload decoded");

// --- detection: base64url (contains - or _) ---
var urlToken = Logic.encode({ last_id: "abc?def>ghi", sort_key: "x~y" }, "url");
ok(/[-_]/.test(urlToken), "url token contains a URL-safe-only char");
var d2 = Logic.detect(urlToken);
eq(d2.kind, "base64url", "base64url detected");
eq(d2.alphabet, "url", "url alphabet reported");
eq(d2.payload.last_id, "abc?def>ghi", "base64url payload decoded");

// --- detection: empty / unknown ---
eq(Logic.detect("").kind, "empty", "empty input");
eq(Logic.detect("!!!not-a-token!!!").kind, "unknown", "garbage input");

// --- decode: fields and strategy ---
var dec = Logic.decode(stdToken);
ok(dec.ok, "decode ok");
eq(dec.kind, "base64", "decode kind");
ok(dec.fields.length >= 2, "fields flattened");
ok(dec.strategy.indexOf("Offset") !== -1, "offset strategy explained");
ok(dec.strategy.indexOf("timestamp") !== -1, "timestamp noted");

// --- decode: keyset strategy ---
var keyset = Logic.decode(Logic.encode({ last_id: 42, sort_key: "2024-01-01" }, "std"));
ok(keyset.strategy.indexOf("Keyset") !== -1, "keyset strategy explained");

// --- decode: unknown fields fallback ---
var odd = Logic.decode(Logic.encode({ foo: 1 }, "std"));
ok(odd.strategy.indexOf("No common pagination fields") !== -1, "fallback strategy");

// --- encode round-trip ---
var payload = { offset: 40, limit: 20 };
var enc = Logic.encode(payload, "std");
var back = Logic.decode(enc);
eq(back.payload.offset, 40, "round-trip offset");
eq(back.payload.limit, 20, "round-trip limit");

// --- encode url round-trip ---
var encUrl = Logic.encode({ last_id: "a+b/c" }, "url");
ok(!/[+/]/.test(encUrl), "url encoding has no + or /");
var backUrl = Logic.decode(encUrl);
eq(backUrl.payload.last_id, "a+b/c", "url round-trip");

// --- describeField ---
eq(Logic.describeField("offset", 5).indexOf("offset") !== -1, true, "describe offset");
eq(Logic.describeField("unknown_field", 1), "", "unknown field has no meaning");

// --- flattenFields nested ---
var flat = Logic.flattenFields({ a: { b: 1 }, c: 2 }, "");
eq(flat.length, 2, "nested flatten count");
eq(flat[0].key, "a.b", "nested key path");

console.log("ok - " + checks + " checks passed");
