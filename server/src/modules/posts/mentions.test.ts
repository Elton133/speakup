import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_MENTIONS, mentionedHandles } from "./mentions.ts";

test("picks up handles, lowercased, once each, in order", () => {
  assert.deepEqual(mentionedHandles("Thanks @Ada and @kwame_test! cc @ada"), ["ada", "kwame_test"]);
});

test("ignores emails, too-short handles and double underscores", () => {
  assert.deepEqual(mentionedHandles("mail ada@example.com or @jo, @a__b"), []);
});

test("a trailing underscore or punctuation is not part of the handle", () => {
  assert.deepEqual(mentionedHandles("(@yaw_), @efua."), ["yaw", "efua"]);
});

test("caps how many people one post can mention", () => {
  const body = Array.from({ length: 15 }, (_, i) => `@user${i}`).join(" ");
  assert.equal(mentionedHandles(body).length, MAX_MENTIONS);
});
