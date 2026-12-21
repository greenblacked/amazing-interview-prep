import assert from "node:assert/strict";
import test from "node:test";
import { trackContent } from "../public/bank.mjs";

test("low-level design and AI coding content are complete", () => {
  assert.equal(trackContent("low-level-design").complete, true);
  assert.equal(trackContent("ai-coding").complete, true);
});
