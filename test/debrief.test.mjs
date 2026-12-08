import test from "node:test";
import assert from "node:assert/strict";
import { questions } from "../public/bank.mjs";
import { createSession } from "../public/session.mjs";
import {
  wordCount, addTime, summarize, toMarkdown, historyEntry, readiness,
} from "../public/debrief.mjs";

function fullSession() {
  const s = createSession({ track: "coding", level: "Senior",
    cases: questions("coding", "Senior"), attempt: 0, now: 1000 });
  const [q0, q1] = s.questions;
  Object.assign(q0, { notes: "two pointers", reviewed: true, spentMs: 6 * 60000,
    selfReview: { confidence: "strong", strengths: "", improve: "",
      scores: { concept: 2, example: 0, cost: 1 } } });
  q1.selfReview = { ...q1.selfReview, confidence: "stuck", scores: { example: 0 } };
  const p = s.questions.find(q => q.kind === "Practical");
  Object.assign(p, { notes: "x", revealedBeforeNotes: true, spentMs: 5 * 60000,
    selfReview: { ...p.selfReview, scores: { clarify: 1, tests: 0, unknownId: 2 } } });
  s.finishedAt = 1000 + 50 * 60000;
  s.status = "complete";
  return { s, q0, q1, p };
}

test("summarize aggregates scores, flags and focus", () => {
  const { s, q0, q1, p } = fullSession();
  const sum = summarize(s);
  assert.equal(sum.total, 12);
  assert.equal(sum.reviewed, 1);
  assert.equal(sum.withNotes, 2);
  assert.deepEqual(sum.stuck.map(i => i.title), [q1.title]);
  assert.ok(sum.peeked.some(i => i.title === p.title));
  assert.ok(sum.overTime.some(i => i.title === q0.title));
  assert.ok(!sum.overTime.some(i => i.title === p.title));
  const example = sum.criteria.find(c => c.id === "example");
  assert.equal(example.scored, 2);
  assert.equal(example.average, 0);
  assert.equal(sum.criteria.find(c => c.id === "concept").average, 2);
  assert.ok(!sum.criteria.some(c => c.id === "unknownId"));
  assert.equal(sum.weakest[0].id, "example");
  assert.equal(sum.averageScore, 0.67);
  assert.equal(sum.minutesPracticed, 50);
  assert.ok(sum.focus.length <= 4);
  assert.ok(sum.focus[0].includes(example.label));
});

test("legacy and empty sessions never throw", () => {
  const legacy = { track: "coding", level: "Junior", attempt: 2, startedAt: 1,
    questions: [{ title: "Old", prompt: "p", rubric: "r", notes: "" }] };
  const sum = summarize(legacy);
  assert.equal(sum.averageScore, null);
  assert.equal(sum.items[0].kind, "Practical");
  assert.equal(sum.items[0].allowance, 20);
  const md = toMarkdown(legacy, sum);
  assert.ok(md.includes("Old"));
  assert.ok(!md.includes("undefined") && !md.includes("null"));
  assert.equal(summarize({}).total, 0);
});

test("toMarkdown covers the session", () => {
  const { s } = fullSession();
  const md = toMarkdown(s, summarize(s), "Coding");
  for (const part of ["Coding", "Senior", "## Work on next", ...s.questions.map(q => q.title)]) {
    assert.ok(md.includes(part), part);
  }
  assert.ok(!md.includes("undefined") && !md.includes("null"));
});

test("addTime is pure and clamped", () => {
  const q = { spentMs: 1000 };
  assert.equal(addTime(q, -5), 1000);
  assert.equal(addTime({}, 1e12), 7200000);
  assert.equal(addTime(q, 500), 1500);
  assert.deepEqual(q, { spentMs: 1000 });
});

test("historyEntry and readiness", () => {
  const { s } = fullSession();
  const e = historyEntry(s, summarize(s));
  assert.deepEqual(Object.keys(e), ["id", "track", "level", "attempt", "finishedAt",
    "expired", "total", "reviewed", "withNotes", "averageScore", "weakest"]);
  assert.equal(e.weakest[0], summarize(s).weakest[0].label);
  const mk = (t, weakest, finishedAt) => ({ track: "coding", level: "Senior", finishedAt,
    averageScore: 1, weakest, ...t });
  const hist = [mk({}, ["A"], 3), mk({}, ["A", "B"], 1), mk({}, ["C"], 2),
    { track: "sql", level: "Senior", finishedAt: 4, weakest: ["A"] }];
  const r = readiness(hist, "coding", "Senior");
  assert.equal(r.sessions, 3);
  assert.deepEqual(r.recurringWeak, ["A"]);
  assert.equal(r.lastFinishedAt, 3);
  assert.equal(readiness(null, "coding", "Senior").sessions, 0);
});

test("wordCount treats missing text as empty", () => {
  assert.equal(wordCount(undefined), 0);
  assert.equal(wordCount("  a b  "), 2);
});
