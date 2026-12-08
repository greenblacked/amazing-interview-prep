import test from "node:test";
import assert from "node:assert/strict";
import { tracks, levels } from "../public/bank.mjs";
import {
  briefs, briefFor, trackTag, criteriaFor, criteria, SCORE_LABELS, PACE_LABELS,
  paceFor, formatDuration,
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
