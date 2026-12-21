import test from "node:test";
import assert from "node:assert/strict";
import { tracks, levels } from "../public/bank.mjs";
import {
  briefs, briefFor, trackTag, criteriaFor, criteria, SCORE_LABELS, PACE_LABELS,
  paceFor, formatDuration, shapeFor, paceState, formatClock, LEVEL_SUMMARIES,
} from "../public/prep.mjs";

const slugs = tracks.map(t => t.slug);
const filled = list => list.length > 0 && list.every(s => typeof s === "string" && s.trim() && s.length <= 160);

test("briefs cover exactly the bank tracks", () => {
  assert.deepEqual(Object.keys(briefs).sort(), [...slugs].sort());
});

test("every track and level has a complete brief", () => {
  for (const t of slugs) {
    const bars = new Set();
    for (const l of levels) {
      const b = briefFor(t, l);
      assert.ok(b.focus.trim() && b.bar.trim() && b.tag.trim());
      assert.ok(b.assess.length >= 3 && b.assess.length <= 4 && filled(b.assess));
      assert.ok(b.structure.length >= 4 && b.structure.length <= 6 && filled(b.structure));
      assert.ok(b.pitfalls.length >= 2 && b.pitfalls.length <= 3 && filled(b.pitfalls));
      bars.add(b.bar);
    }
    assert.equal(bars.size, levels.length);
    assert.equal(trackTag(t), briefs[t].tag);
  }
  assert.equal(trackTag("nope"), "PRACTICE");
});

test("briefFor rejects unknown input", () => {
  assert.throws(() => briefFor("nope", "Junior"), RangeError);
  assert.throws(() => briefFor("coding", "Principal"), RangeError);
});

test("criteria are lenient, unique and shaped per kind", () => {
  for (const t of slugs) {
    assert.equal(criteriaFor(t, "Discussion"), criteriaFor(t, "Follow-up"));
    assert.equal(criteriaFor(t, "Practical"), criteriaFor(t, undefined));
    assert.equal(criteriaFor(t, "Practical"), criteria[t].practical);
    const all = [...criteria[t].discussion, ...criteria[t].practical];
    for (const list of [criteria[t].discussion, criteria[t].practical]) {
      assert.ok(list.length >= 3 && list.length <= 4);
    }
    assert.equal(new Set(all.map(c => c.id)).size, all.length);
    assert.ok(all.every(c => c.id && c.label.trim()));
  }
  assert.deepEqual(criteriaFor("nope", "Practical"), []);
  assert.equal(SCORE_LABELS.length, 3);
});

test("pace boundaries", () => {
  assert.equal(paceFor(0), "done");
  assert.equal(paceFor(1), "final");
  assert.equal(paceFor(600000), "final");
  assert.equal(paceFor(600001), "wrap");
  assert.equal(paceFor(1800000), "wrap");
  assert.equal(paceFor(1800001), "steady");
  for (const ms of [-1, 0, 1, 600001, 1800001]) assert.ok(paceFor(ms) in PACE_LABELS);
});

test("formatDuration", () => {
  assert.equal(formatDuration(0), "0 min");
  assert.equal(formatDuration(30000), "under 1 min");
  assert.equal(formatDuration(720000), "12 min");
  assert.equal(formatDuration(4320000), "1 h 12 min");
  assert.equal(formatDuration(7200000), "2 h");
  assert.equal(formatDuration(-5), "0 min");
});

test("every track has a discussion shape within the size limits", () => {
  for (const t of slugs) {
    const shape = briefs[t].discussionShape;
    assert.ok(shape.length >= 4 && shape.length <= 6 && filled(shape), t);
  }
});

test("shapeFor picks the outline by prompt kind", () => {
  for (const t of slugs) {
    assert.equal(shapeFor(t, "Discussion"), briefs[t].discussionShape);
    assert.equal(shapeFor(t, "Follow-up"), briefs[t].discussionShape);
  }
  assert.equal(shapeFor("coding", "Practical"), briefs.coding.structure);
  const plan = shapeFor("engineering-management", "Practical");
  assert.deepEqual(plan, briefs["engineering-management"].practicalShape);
  assert.deepEqual(plan, ["Stakeholders and decision owner", "Your plan and first step",
    "Risks, signals and escalation", "How you check the outcome", "Follow-up and communication"]);
  assert.notDeepEqual(plan, briefs["engineering-management"].structure);
  assert.throws(() => shapeFor("nope", "Practical"), RangeError);
});

test("briefFor does not expose the shape fields", () => {
  for (const t of slugs) {
    for (const l of levels) {
      const b = briefFor(t, l);
      assert.ok(!("discussionShape" in b));
      assert.ok(!("practicalShape" in b));
    }
  }
});

test("paceState lets untimed and paused win, and only flags behind while on pace", () => {
  const MIN = 60_000;
  assert.equal(paceState(0, { timed: false, paused: true, behind: 5 }), "untimed");
  assert.equal(paceState(Infinity, { timed: false }), "untimed");
  for (const ms of [0, 5 * MIN, 20 * MIN, 90 * MIN]) {
    assert.equal(paceState(ms, { paused: true, behind: 3 }), "paused", String(ms));
  }
  assert.equal(paceState(90 * MIN), "steady");
  assert.equal(paceState(90 * MIN, { behind: 1 }), "behind");
  assert.equal(paceState(90 * MIN, { behind: 6 }), "behind");
  assert.equal(paceState(90 * MIN, { behind: 0 }), "steady");
  assert.equal(paceState(90 * MIN, { behind: -2 }), "steady");
  assert.equal(paceState(20 * MIN, { behind: 4 }), "wrap");
  assert.equal(paceState(5 * MIN, { behind: 4 }), "final");
  assert.equal(paceState(0, { behind: 4 }), "done");
  for (const state of [
    paceState(90 * MIN), paceState(90 * MIN, { behind: 2 }), paceState(20 * MIN),
    paceState(5 * MIN), paceState(0), paceState(1, { paused: true }), paceState(1, { timed: false }),
  ]) {
    assert.ok(Object.hasOwn(PACE_LABELS, state), state);
  }
  assert.equal(PACE_LABELS.steady, "On pace");
  assert.equal(PACE_LABELS.behind, "Behind plan");
  assert.equal(PACE_LABELS.paused, "Clock paused");
  assert.equal(PACE_LABELS.untimed, "Untimed");
  assert.ok(Object.isFrozen(PACE_LABELS));
});

test("formatClock counts down in m:ss and h:mm:ss", () => {
  for (const v of [0, -5, NaN, Infinity, undefined]) assert.equal(formatClock(v), "0:00", String(v));
  assert.equal(formatClock(999), "0:00");
  assert.equal(formatClock(59_999), "0:59");
  assert.equal(formatClock(61_000), "1:01");
  assert.equal(formatClock(3_599_000), "59:59");
  assert.equal(formatClock(3_600_000), "1:00:00");
  assert.equal(formatClock(7_322_000), "2:02:02");
});

test("LEVEL_SUMMARIES is frozen and gives each level its own summary", () => {
  assert.ok(Object.isFrozen(LEVEL_SUMMARIES));
  assert.deepEqual(Object.keys(LEVEL_SUMMARIES), [...levels]);
  const texts = levels.map(level => LEVEL_SUMMARIES[level]);
  assert.ok(texts.every(text => typeof text === "string" && text.trim().length > 0));
  assert.equal(new Set(texts).size, 3);
});
