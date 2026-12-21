import assert from "node:assert/strict";
import test from "node:test";
import { levels, practiceAnswer, trackContent } from "../public/bank.mjs";

test("engineering management and coding content are complete", () => {
  assert.equal(trackContent("engineering-management").complete, true);
  assert.equal(trackContent("coding").complete, true);
});

test("the strategy round carries the moved senior model answer", () => {
  const strategy = trackContent("engineering-management").oral["oral-strategy"];
  assert.ok(strategy.answer.Senior.join(" ").includes("shared Kubernetes cluster"));
  assert.ok(practiceAnswer("engineering-management", "oral-strategy", "Senior").join(" ").includes("shared Kubernetes cluster"));
  for (const level of levels) {
    assert.ok(practiceAnswer("engineering-management", "oral-strategy-follow-up", level).length >= 1);
  }
});
