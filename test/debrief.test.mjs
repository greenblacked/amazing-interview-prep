import test from "node:test";
import assert from "node:assert/strict";
import { questions } from "../public/bank.mjs";
import { createSession } from "../public/session.mjs";
import { criteriaFor } from "../public/prep.mjs";
import {
  wordCount, addTime, summarize, toMarkdown, historyEntry, readiness,
  spentMinutes, isOverTime, localDate, fence, attemptSummary,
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
  assert.equal(sum.minutesPracticed, 11);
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

function noted(level) {
  const s = createSession({ track: "coding", level,
    cases: questions("coding", level), attempt: 0, now: 0 });
  s.questions.forEach(q => { q.notes = "answer"; });
  return s;
}

test("spentMinutes rounds up and isOverTime agrees with summarize", () => {
  assert.equal(spentMinutes(0), 0);
  assert.equal(spentMinutes(1), 1);
  assert.equal(spentMinutes(300000), 5);
  assert.equal(isOverTime(300000, 5), false);
  assert.equal(spentMinutes(310000), 6);
  assert.equal(isOverTime(310000, 5), true);
  for (const [ms, over] of [[310000, true], [300000, false]]) {
    const s = noted("Junior");
    s.questions[0].spentMs = ms;
    const item = summarize(s).items[0];
    assert.equal(item.allowance, 5);
    assert.equal(item.spentMin, spentMinutes(ms));
    assert.equal(item.overTime, over);
  }
});

test("focus fallback depends on scoring and level", () => {
  const unscored = summarize(noted("Mid-level"));
  assert.deepEqual(unscored.focus,
    ["Score each prompt next time so the debrief can point to a weak spot."]);
  for (const [level, line] of [
    ["Mid-level", "Repeat this level with the other case group, or try the next level up."],
    ["Senior", "Repeat this level with the other case group to confirm the result."],
  ]) {
    const s = noted(level);
    s.questions.forEach(q => {
      q.selfReview = { ...q.selfReview,
        scores: Object.fromEntries(criteriaFor("coding", q.kind).map(c => [c.id, 2])) };
    });
    assert.deepEqual(summarize(s).focus, [line], level);
  }
});

test("focus keeps weak, stuck, peeked and over-time, in that order, and drops the rest", () => {
  const s = noted("Senior");
  s.questions[0].selfReview = { ...s.questions[0].selfReview, scores: { concept: 0 } };
  s.questions[1].selfReview = { ...s.questions[1].selfReview, confidence: "stuck" };
  s.questions[2].revealedBeforeNotes = true;
  s.questions[3].spentMs = 6 * 60000;
  s.questions[4].notes = "";
  const { focus } = summarize(s);
  assert.equal(focus.length, 4);
  assert.match(focus[0], /^Practice /);
  assert.match(focus[1], /you marked it stuck/);
  assert.match(focus[2], /without looking at the model answer/);
  assert.match(focus[3], /pacing/);
  assert.ok(!focus.some(line => line.startsWith("Draft an answer")));
});

test("minutesPracticed uses prompt time first, then the clamped wall clock", () => {
  const H = 3600000;
  const base = { questions: [{}, {}] };
  assert.equal(summarize({ ...base, startedAt: 0, finishedAt: 24 * H }).minutesPracticed, 120);
  assert.equal(summarize({ ...base, startedAt: 5, finishedAt: 5 }).minutesPracticed, 1);
  assert.equal(summarize({ ...base, startedAt: 0 }).minutesPracticed, null);
  assert.equal(summarize({ ...base, startedAt: 0, deadlineAt: 30 * 60000, finishedAt: 10 * H })
    .minutesPracticed, 30);
  assert.equal(summarize({ questions: [{ spentMs: 3 * 60000 }, { spentMs: 2 * 60000 }, { spentMs: -5 }],
    startedAt: 0, finishedAt: 10 * H }).minutesPracticed, 5);
});

test("toMarkdown fences notes and separates blocks", () => {
  const { s } = fullSession();
  s.questions[0].notes = "Approach\n# Edge cases\n```js";
  const lines = toMarkdown(s, summarize(s), "Coding").split("\n");
  const at = lines.indexOf("# Edge cases");
  assert.ok(at > 1);
  assert.match(lines[at - 2], /^`{4,}$/);
  assert.equal(lines[at - 1], "Approach");
  assert.equal(lines[at + 1], "```js");
  assert.match(lines[at + 2], /^`{4,}$/);
  const meta = lines.findIndex(l => l.includes("session 1"));
  assert.equal(lines[meta + 1], "");
  assert.ok(lines[meta + 2].startsWith("Reviewed"));
  assert.ok(lines.includes("**Notes**"));
  assert.equal(fence("a"), "```\na\n```");
});

test("localDate formats the local calendar day and rejects bad stamps", () => {
  assert.equal(localDate(new Date(2026, 11, 8, 23, 30).getTime()), "2026-12-08");
  assert.equal(localDate(NaN), "");
  assert.equal(localDate(undefined), "");
});

test("readiness windows the newest three and counts a label once per session", () => {
  const scores = [0.5, 1, null, 1.5, 2];
  const weak = [["Z"], ["Z"], ["X", "X"], ["Y"], ["Y"]];
  const hist = [3, 5, 1, 4, 2].map(finishedAt => ({ track: "coding", level: "Senior", finishedAt,
    averageScore: scores[finishedAt - 1], weakest: weak[finishedAt - 1] }));
  const r = readiness(hist, "coding", "Senior");
  assert.equal(r.sessions, 5);
  assert.deepEqual(r.averages, [1.5, 2]);
  assert.deepEqual(r.recurringWeak, ["Y"]);
  assert.equal(r.lastFinishedAt, 5);
});

test("historyEntry keeps expired and null scores", () => {
  const s = noted("Senior");
  s.finishedAt = 9;
  s.expired = true;
  const e = historyEntry(s, summarize(s));
  assert.equal(e.expired, true);
  assert.equal(e.averageScore, null);
});

test("summarize reports an untimed session and rounds the paused minutes", () => {
  const { s } = fullSession();
  const plain = summarize(s);
  assert.equal(plain.timed, true);
  assert.equal(plain.pausedMinutes, 0);
  const untimed = summarize({ ...s, timed: false });
  assert.equal(untimed.timed, false);
  assert.equal(summarize({ ...s, pausedTotalMs: 12 * 60000 + 20000 }).pausedMinutes, 12);
  assert.equal(summarize({ ...s, pausedTotalMs: 12 * 60000 + 40000 }).pausedMinutes, 13);
  for (const bad of [-5, "x", NaN, null]) assert.equal(summarize({ ...s, pausedTotalMs: bad }).pausedMinutes, 0);
  assert.equal(summarize({}).timed, true);
});

test("minutesPracticed is capped at two hours only for a timed session", () => {
  const MIN = 60000;
  const questions = [{ spentMs: 100 * MIN }, { spentMs: 80 * MIN }];
  assert.equal(summarize({ questions }).minutesPracticed, 120);
  assert.equal(summarize({ questions, timed: false }).minutesPracticed, 180);
  assert.equal(summarize({ questions: [{}], timed: false, startedAt: 0, finishedAt: 200 * MIN })
    .minutesPracticed, 200);
});

test("minutesPracticed fallback subtracts the paused time", () => {
  const MIN = 60000;
  const base = { questions: [{}, {}], startedAt: 0, finishedAt: 50 * MIN };
  assert.equal(summarize(base).minutesPracticed, 50);
  assert.equal(summarize({ ...base, pausedTotalMs: 20 * MIN }).minutesPracticed, 30);
  assert.equal(summarize({ ...base, pausedTotalMs: 500 * MIN }).minutesPracticed, 1);
  assert.equal(summarize({ ...base, questions: [{ spentMs: 5 * MIN }], pausedTotalMs: 20 * MIN })
    .minutesPracticed, 5);
});

test("toMarkdown meta line notes an untimed session and paused time", () => {
  const { s } = fullSession();
  const metaOf = session => toMarkdown(session, summarize(session), "Coding").split("\n")[2];
  const plain = metaOf(s);
  assert.ok(!plain.includes("untimed") && !plain.includes("paused"));
  assert.equal(metaOf({ ...s, timed: false }), plain + " · untimed");
  assert.equal(metaOf({ ...s, pausedTotalMs: 12 * 60000 }), plain + " · clock paused 12 min");
  assert.equal(metaOf({ ...s, timed: false, pausedTotalMs: 12 * 60000 }),
    plain + " · untimed · clock paused 12 min");
  for (const extra of [{ timed: false }, { pausedTotalMs: 12 * 60000 }]) {
    const md = toMarkdown({ ...s, ...extra }, summarize({ ...s, ...extra }), "Coding");
    assert.ok(!md.includes("undefined") && !md.includes("null"));
  }
  const noDate = { questions: [{ title: "T" }], timed: false };
  const md = toMarkdown(noDate, summarize(noDate), "Coding");
  assert.ok(md.includes(" · session 1 · untimed"));
  assert.ok(!md.includes("undefined") && !md.includes("null"));
});

test("attemptSummary builds the heading and meta line of a history row", () => {
  const stamp = new Date(2026, 11, 8, 12).getTime();
  const full = attemptSummary({ id: "a", attempt: 2, finishedAt: stamp, averageScore: 1.5,
    total: 12, reviewed: 3, withNotes: 4, expired: true, archived: true });
  assert.deepEqual(full, {
    id: "a", date: "2026-12-08", label: "Session 3", heading: "2026-12-08 · Session 3",
    meta: "Average 1.5/2 · reviewed 3/12 · notes on 4/12", expired: true, archived: true,
  });
  const bare = attemptSummary({ id: "b", attempt: 0, averageScore: null, total: 12, reviewed: 8, withNotes: 10 });
  assert.equal(bare.heading, "Session 1");
  assert.equal(bare.date, "");
  assert.equal(bare.meta, "Not scored · reviewed 8/12 · notes on 10/12");
  assert.equal(bare.expired, false);
  assert.equal(bare.archived, false);
  assert.equal(attemptSummary({ attempt: 1, averageScore: 0.666 }).meta, "Average 0.7/2");
  assert.equal(attemptSummary({}).meta, "Not scored");
  assert.equal(attemptSummary({ attempt: -3 }).label, "Session 1");
  assert.equal(attemptSummary({ attempt: "2" }).label, "Session 1");
  assert.equal(attemptSummary({ expired: "yes", archived: 1 }).expired, false);
});
