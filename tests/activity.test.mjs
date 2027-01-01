import test from "node:test";
import assert from "node:assert/strict";
import { activity } from "../site/activity.js";

test("a builder's post glow fades after a day and goes quiet after two", () => {
  const at = "2027-01-01T00:00:00Z";
  const day = 86400000;
  assert.equal(activity(undefined), "quiet");
  assert.equal(activity(at, Date.parse(at) + day - 1), "bright");
  assert.equal(activity(at, Date.parse(at) + day), "fading");
  assert.equal(activity(at, Date.parse(at) + 2 * day), "quiet");
});
