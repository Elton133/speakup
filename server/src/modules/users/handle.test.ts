import { test } from "node:test";
import assert from "node:assert/strict";
import { HANDLE_CHANGE_DAYS, handleChangeAvailableAt } from "../../models/user.ts";

const DAY = 86_400_000;

test("a username never changed can be changed now", () => {
  assert.equal(handleChangeAvailableAt({ handleChangedAt: null }), null);
  assert.equal(handleChangeAvailableAt({}), null);
});

test("a recent change locks it until the cooldown ends", () => {
  const changed = new Date(Date.now() - 3 * DAY);
  const next = handleChangeAvailableAt({ handleChangedAt: changed });
  assert.ok(next);
  assert.equal(next.getTime(), changed.getTime() + HANDLE_CHANGE_DAYS * DAY);
});

test("after the cooldown it is free again", () => {
  const changed = new Date(Date.now() - (HANDLE_CHANGE_DAYS + 1) * DAY);
  assert.equal(handleChangeAvailableAt({ handleChangedAt: changed }), null);
});
