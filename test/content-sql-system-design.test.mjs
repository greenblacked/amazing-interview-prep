import assert from "node:assert/strict";
import test from "node:test";
import { trackContent } from "../public/bank.mjs";

test("sql and system design content are complete", () => {
  assert.equal(trackContent("sql").complete, true);
  assert.equal(trackContent("system-design").complete, true);
});
