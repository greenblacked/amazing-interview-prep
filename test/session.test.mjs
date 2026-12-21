import test from "node:test";
import assert from "node:assert/strict";
import {
  createSession,
  remainingMs,
  withScore,
  withReflection,
  revealOutcome,
  finishedAtFor,
  isExpiredInProgress,
  liveSpentMs,
  isTimed,
  isPaused,
  pauseClock,
  resumeClock,
  plannedIndexAt,
  planStatus,
  practicedMs,
  SESSION_MINUTES,
  QUESTION_MINUTES,
  APP_TITLE,
  WARNING_MINUTES,
  warningThreshold,
  warningText,
  documentTitle,
  leaveHint,
  notesFileName,
} from "../public/session.mjs";
import { discussionRounds, slugId } from "../public/bank.mjs";

const cases = Array.from({ length: 12 }, (_, index) => ({
  title: `Prompt ${index + 1}`,
  prompt: `Scenario ${index + 1}`,
  rubric: `Review ${index + 1}`,
}));

test("creates a two-hour session of eight spoken questions and four practical cases with initialized private work fields", () => {
  const session = createSession({
    track: "coding",
    level: "Senior",
    cases,
    attempt: 0,
    now: 1000,
  });
  assert.equal(session.durationMs, 120 * 60 * 1000);
  assert.equal(SESSION_MINUTES, 120);
  assert.equal(session.questions.reduce((n, q) => n + q.minutes, 0), 120);
  assert.equal(session.questions.filter(q => q.kind === "Practical").length, 4);
  assert.equal(QUESTION_MINUTES, 20);
  assert.equal(session.deadlineAt, 1000 + 120 * 60 * 1000);
  assert.equal(session.status, "in-progress");
  assert.equal(session.questions.length, 12);
  assert.ok(
    session.questions.filter(q => q.kind === "Practical").every((question) =>
      cases.some((item) => item.title === question.title),
    ),
  );
  assert.ok(
    session.questions.every(
      (question) => question.notes === "" && question.reviewed === false,
    ),
  );
});

test("alternates complementary groups with no repeated cases across consecutive attempts", () => {
  for (const attempt of [0, 1, 2, 3, 10, 11, 12, 13]) {
    const current = createSession({
      track: "coding",
      level: "Senior",
      cases,
      attempt,
      now: 1000,
    });
    const next = createSession({
      track: "coding",
      level: "Senior",
      cases,
      attempt: attempt + 1,
      now: 2000,
    });
    const currentTitles = current.questions.map((item) => item.title);
    const nextTitles = next.questions.map((item) => item.title);
    assert.equal(currentTitles.length, 12);
    assert.equal(nextTitles.length, 12);
    assert.equal(
      new Set([...currentTitles, ...nextTitles]).size,
      24,
      `attempts ${attempt} and ${attempt + 1}`,
    );
  }
});

test("keeps the same attempt reproducible and uses the complementary group at the cycle boundary", () => {
  const first = createSession({
    track: "coding",
    level: "Senior",
    cases,
    attempt: 11,
    now: 1000,
  });
  const repeated = createSession({
    track: "coding",
    level: "Senior",
    cases,
    attempt: 11,
    now: 2000,
  });
  const next = createSession({
    track: "coding",
    level: "Senior",
    cases,
    attempt: 12,
    now: 3000,
  });
  assert.deepEqual(
    first.questions.map((item) => item.title),
    repeated.questions.map((item) => item.title),
  );
  assert.equal(
    new Set([...first.questions, ...next.questions].map((item) => item.title))
      .size,
    24,
  );
});

test("validates inputs and computes remaining time without going negative", () => {
  assert.throws(
    () => createSession({ track: "", level: "Junior", cases }),
    TypeError,
  );
  assert.throws(
    () => createSession({ track: "coding", level: "Junior", cases: [] }),
    TypeError,
  );
  const session = createSession({
    track: "sql",
    level: "Mid-level",
    cases,
    now: 10,
  });
  assert.equal(remainingMs(session, 10), SESSION_MINUTES * 60_000);
  assert.equal(remainingMs(session, session.deadlineAt + 500), 0);
});

test("each track uses twelve distinct discussion pairs across three interviews", async () => {
  const { tracks, levels, questions } = await import("../public/bank.mjs");
  for (const { slug: track } of tracks) {
    for (const level of levels) {
      const pool = questions(track, level);
      const interviews = [0, 1, 2].map(attempt =>
        createSession({ track, level, cases: pool, attempt }).questions);
      const spoken = interviews.flat().filter(q => q.kind !== "Practical");
      assert.equal(new Set(spoken.map(q => q.prompt)).size, 24);
    }
  }
});

test("withScore merges one criterion without touching the rest or the input", () => {
  const input = { confidence: "ok", strengths: "s", improve: "i", scores: { a: 1, b: 2 } };
  const before = structuredClone(input);
  const next = withScore(input, "c", 0);
  assert.deepEqual(next, { confidence: "ok", strengths: "s", improve: "i", scores: { a: 1, b: 2, c: 0 } });
  assert.deepEqual(input, before);
  const cleared = withScore(input, "a", null);
  assert.deepEqual(cleared.scores, { b: 2 });
  assert.deepEqual(withScore(input, "b", undefined).scores, { a: 1 });
  assert.deepEqual(input, before);
  assert.deepEqual(withScore(undefined, "a", 2),
    { confidence: "", strengths: "", improve: "", scores: { a: 2 } });
});

test("withReflection keeps the existing scores", () => {
  const input = { confidence: "", strengths: "", improve: "", scores: { a: 1 } };
  const next = withReflection(input, { confidence: "strong", strengths: "x", improve: "y" });
  assert.deepEqual(next, { confidence: "strong", strengths: "x", improve: "y", scores: { a: 1 } });
  assert.deepEqual(input.scores, { a: 1 });
  assert.equal(input.confidence, "");
});

test("revealOutcome records whether notes were written first", () => {
  assert.deepEqual(revealOutcome("", 9), { revealedAt: 9, revealedBeforeNotes: true });
  assert.equal(revealOutcome("  ", 9).revealedBeforeNotes, true);
  assert.equal(revealOutcome(undefined, 9).revealedBeforeNotes, true);
  const written = revealOutcome("x", 9);
  assert.equal(written.revealedBeforeNotes, false);
  assert.equal(written.revealedAt, 9);
});

test("finishedAtFor never records a time past the deadline", () => {
  const session = { deadlineAt: 1000 };
  assert.equal(finishedAtFor(session, true, 5000), 1000);
  assert.equal(finishedAtFor(session, true, 400), 400);
  assert.equal(finishedAtFor(session, false, 5000), 5000);
  assert.equal(finishedAtFor({}, true, 5000), 5000);
});

test("isExpiredInProgress only flags in-progress sessions past the deadline", () => {
  assert.equal(isExpiredInProgress({ status: "in-progress", deadlineAt: 1000 }, 1000), true);
  assert.equal(isExpiredInProgress({ status: "in-progress", deadlineAt: 1000 }, 5000), true);
  assert.equal(isExpiredInProgress({ status: "in-progress", deadlineAt: 1000 }, 500), false);
  assert.equal(isExpiredInProgress({ status: "complete", deadlineAt: 1000 }, 5000), false);
  assert.equal(isExpiredInProgress({ status: "in-progress" }, 5000), false);
});

test("liveSpentMs adds the open stretch to saved time", () => {
  assert.equal(liveSpentMs(1000, null, 5000), 1000);
  assert.equal(liveSpentMs(1000, 2000, 5000), 4000);
  assert.equal(liveSpentMs(undefined, 6000, 5000), 0);
});

test("session items carry stable unique ids, with follow-ups suffixed", async () => {
  const { questions } = await import("../public/bank.mjs");
  const session = createSession({
    track: "coding",
    level: "Senior",
    cases: questions("coding", "Senior"),
    attempt: 0,
    now: 0,
  });
  const discussion = session.questions.filter(q => q.kind === "Discussion");
  const followUps = session.questions.filter(q => q.kind === "Follow-up");
  assert.equal(discussion.length, 4);
  assert.equal(followUps.length, 4);
  assert.ok(discussion.every(q => /^oral-[a-z0-9-]+$/.test(q.id)));
  assert.ok(followUps.every(q => q.id.endsWith("-follow-up")));
  assert.equal(session.questions.length, 12);
  assert.equal(new Set(session.questions.map(q => q.id)).size, 12);
});

const H = 3_600_000;
const MIN = 60_000;
const fresh = (extra = {}) => createSession({ track: "coding", level: "Senior", cases, attempt: 0, now: 1000, ...extra });

test("a new session is timed, running and has no pause history", () => {
  const s = fresh();
  assert.equal(s.timed, true);
  assert.equal(s.deadlineAt, 1000 + 2 * H);
  assert.equal(s.pausedAt, null);
  assert.equal(s.pausedRemainingMs, null);
  assert.equal(s.pausedTotalMs, 0);
  assert.equal(isTimed(s), true);
  assert.equal(isPaused(s), false);
});

test("an untimed session has no deadline and never expires", () => {
  const s = fresh({ timed: false });
  assert.equal(s.timed, false);
  assert.equal(s.deadlineAt, null);
  assert.equal(isTimed(s), false);
  assert.equal(isPaused(s), false);
  assert.equal(remainingMs(s, 5), Infinity);
  assert.equal(isExpiredInProgress(s, 1e15), false);
  assert.equal(finishedAtFor(s, true, 5000), 5000);
  assert.equal(planStatus(s, 5000), null);
  assert.equal(isTimed({}), true);
});

test("pauseClock freezes the time left whatever the clock does afterwards", () => {
  const s = fresh();
  const T = 1000 + 10 * MIN;
  const paused = pauseClock(s, T);
  const frozen = 2 * H - 10 * MIN;
  assert.equal(isPaused(paused), true);
  assert.equal(paused.pausedAt, T);
  assert.equal(paused.pausedRemainingMs, frozen);
  assert.equal(remainingMs(paused, T + H), frozen);
  assert.equal(remainingMs(paused, T - H), frozen);
  assert.equal(remainingMs(paused, s.deadlineAt + 5 * H), frozen);
});

test("a paused session never counts as expired", () => {
  const paused = pauseClock(fresh(), 2000);
  assert.equal(isExpiredInProgress(paused, paused.deadlineAt + 10 * H), false);
  assert.equal(isExpiredInProgress(fresh(), fresh().deadlineAt + 1), true);
});

test("resumeClock restarts from the frozen time and adds the pause to the total", () => {
  const s = fresh();
  const paused = pauseClock(s, 1000 + 30 * MIN);
  const frozen = paused.pausedRemainingMs;
  const X = 45 * MIN;
  const resumed = resumeClock(paused, paused.pausedAt + X);
  assert.equal(resumed.deadlineAt, paused.pausedAt + X + frozen);
  assert.equal(resumed.pausedAt, null);
  assert.equal(resumed.pausedRemainingMs, null);
  assert.equal(resumed.pausedTotalMs, X);
  assert.equal(isPaused(resumed), false);
  assert.equal(remainingMs(resumed, paused.pausedAt + X), frozen);
  const again = resumeClock(pauseClock(resumed, resumed.deadlineAt - 60 * MIN), resumed.deadlineAt + 1000);
  assert.equal(again.pausedTotalMs, X + 60 * MIN + 1000);
});

test("resumeClock with a clock that moved back adds no pause time", () => {
  const paused = pauseClock(fresh(), 50_000);
  const resumed = resumeClock(paused, 10_000);
  assert.equal(resumed.pausedTotalMs, 0);
  assert.equal(resumed.deadlineAt, 10_000 + paused.pausedRemainingMs);
});

test("pauseClock and resumeClock never mutate their input", () => {
  const s = fresh();
  const before = structuredClone(s);
  const paused = pauseClock(s, 5000);
  assert.notEqual(paused, s);
  assert.deepEqual(s, before);
  const pausedBefore = structuredClone(paused);
  const resumed = resumeClock(paused, 9000);
  assert.notEqual(resumed, paused);
  assert.deepEqual(paused, pausedBefore);
});

test("a paused session survives a save and reload", () => {
  const paused = pauseClock(fresh(), 5000);
  const parsed = JSON.parse(JSON.stringify(paused));
  assert.equal(remainingMs(parsed, 5000 + 30 * H), remainingMs(paused, 5000));
  assert.equal(isPaused(parsed), true);
  const resumed = resumeClock(parsed, 5000 + 30 * H);
  assert.equal(resumed.deadlineAt, 5000 + 30 * H + paused.pausedRemainingMs);
  assert.equal(resumed.pausedTotalMs, 30 * H);
});

test("pause and resume are no-ops that return the same object", () => {
  const untimed = fresh({ timed: false });
  assert.equal(pauseClock(untimed, 5000), untimed);
  const paused = pauseClock(fresh(), 5000);
  assert.equal(pauseClock(paused, 6000), paused);
  const complete = { ...fresh(), status: "complete" };
  assert.equal(pauseClock(complete, 5000), complete);
  const s = fresh();
  assert.equal(pauseClock(s, s.deadlineAt), s);
  assert.equal(pauseClock(s, s.deadlineAt + 1), s);
  assert.equal(resumeClock(s, 5000), s);
  assert.equal(resumeClock(untimed, 5000), untimed);
});

test("plannedIndexAt walks the planned windows of a real session", () => {
  const s = fresh();
  assert.equal(s.questions.length, 12);
  const at = minutes => plannedIndexAt(s, minutes * MIN);
  assert.equal(at(0), 0);
  assert.equal(plannedIndexAt(s, 5 * MIN - 1000), 0);
  assert.equal(at(5), 1);
  assert.equal(plannedIndexAt(s, 40 * MIN - 1000), 7);
  assert.equal(at(40), 8);
  assert.equal(at(60), 9);
  assert.equal(plannedIndexAt(s, 120 * MIN - 1000), 11);
  assert.equal(at(500), 11);
  assert.equal(plannedIndexAt(s, -1), 0);
});

test("plannedIndexAt gives legacy questions twenty-minute windows and tolerates no questions", () => {
  const legacy = { questions: [{}, {}, {}] };
  assert.equal(plannedIndexAt(legacy, 19 * MIN), 0);
  assert.equal(plannedIndexAt(legacy, 20 * MIN), 1);
  assert.equal(plannedIndexAt(legacy, 59 * MIN), 2);
  assert.equal(plannedIndexAt(legacy, 600 * MIN), 2);
  assert.equal(plannedIndexAt({ questions: [] }, 10 * MIN), 0);
  assert.equal(plannedIndexAt({}, 10 * MIN), 0);
});

test("planStatus reports how far behind the plan the current prompt is", () => {
  const s = { ...fresh(), currentIndex: 2 };
  assert.deepEqual(planStatus(s, s.startedAt + 45 * MIN), { plannedIndex: 8, behind: 6 });
  assert.deepEqual(planStatus({ ...s, currentIndex: 9 }, s.startedAt + 45 * MIN), { plannedIndex: 8, behind: -1 });
  const paused = pauseClock(s, s.startedAt + 45 * MIN);
  assert.deepEqual(planStatus(paused, s.startedAt + 90 * H), { plannedIndex: 8, behind: 6 });
  assert.equal(planStatus({ ...s, status: "complete" }, s.startedAt), null);
  assert.equal(planStatus({ ...s, questions: [] }, s.startedAt), null);
  assert.deepEqual(planStatus(s, s.startedAt + 500 * H), { plannedIndex: 11, behind: 9 });
});

test("practicedMs sums saved prompt time and the open stretch", () => {
  const s = { questions: [{ spentMs: 1000 }, { spentMs: -500 }, {}, { spentMs: 2000 }] };
  assert.equal(practicedMs(s, 9000, null), 3000);
  assert.equal(practicedMs(s, 9000, undefined), 3000);
  assert.equal(practicedMs(s, 9000, 6000), 6000);
  assert.equal(practicedMs(s, 9000, 12000), 3000);
  assert.equal(practicedMs({}, 9000, 8000), 1000);
});

test("untimed and paused sessions keep oral ids and level openings", () => {
  const s = createSession({ track: "coding", level: "Junior", cases, attempt: 0, now: 0, timed: false });
  const tuples = discussionRounds("coding", "Junior");
  const discussion = s.questions.filter(q => q.kind === "Discussion");
  const followUps = s.questions.filter(q => q.kind === "Follow-up");
  assert.equal(discussion.length, 4);
  assert.equal(followUps.length, 4);
  for (const q of discussion) {
    assert.match(q.id, /^oral-[a-z0-9-]+$/);
    const tuple = tuples.find(([title]) => "oral-" + slugId(title) === q.id);
    assert.ok(tuple, q.id);
    assert.equal(q.prompt, tuple[1]);
  }
  const ids = new Set(discussion.map(q => q.id));
  for (const q of followUps) {
    assert.ok(q.id.endsWith("-follow-up"));
    assert.ok(ids.has(q.id.slice(0, -"-follow-up".length)), q.id);
  }
  const timed = createSession({ track: "coding", level: "Junior", cases, attempt: 0, now: 0 });
  assert.deepEqual(pauseClock(timed, 5000).questions, timed.questions);
  assert.deepEqual(resumeClock(pauseClock(timed, 5000), 9000).questions, timed.questions);
});

test("a legacy saved session without timed or pause fields stays timed", () => {
  assert.equal(isTimed({}), true);
  assert.equal(isPaused({ deadlineAt: 1 }), false);
  assert.equal(remainingMs({ deadlineAt: 5000 }, 1000), 4000);
});

const TITLE_SUFFIX = " · Amazing Interview Prep";

test("warningThreshold picks the smallest covering threshold", () => {
  assert.equal(warningThreshold(31 * MIN), null);
  assert.equal(warningThreshold(30 * MIN), 30);
  assert.equal(warningThreshold(30 * MIN + 1), null);
  assert.equal(warningThreshold(30 * MIN - 1000), 30);
  assert.equal(warningThreshold(10 * MIN), 10);
  assert.equal(warningThreshold(10 * MIN + 1), 30);
  assert.equal(warningThreshold(5 * MIN), 5);
  assert.equal(warningThreshold(60_000), 1);
  assert.equal(warningThreshold(1), 1);
  for (const bad of [0, -5, NaN, Infinity]) assert.equal(warningThreshold(bad), null);
});

test("warningText gives the exact sentences", () => {
  assert.equal(warningText(30), "Less than 30 minutes left.");
  assert.equal(warningText(10), "Less than 10 minutes left. Start wrapping up your current answer.");
  assert.equal(warningText(5), "Less than 5 minutes left.");
  assert.equal(warningText(1), "Less than 1 minute left. Finish your current thought.");
  assert.equal(warningText(null), "");
  assert.equal(warningText(7), "");
});

test("WARNING_MINUTES is frozen", () => {
  assert.ok(Object.isFrozen(WARNING_MINUTES));
  assert.deepEqual([...WARNING_MINUTES], [30, 10, 5, 1]);
});

test("documentTitle shows the time left, pause state and view", () => {
  assert.equal(documentTitle("session", { ms: 7_200_000 }), `2 h left${TITLE_SUFFIX}`);
  assert.equal(documentTitle("session", { ms: 4_320_000 }), `1 h 12 min left${TITLE_SUFFIX}`);
  assert.equal(documentTitle("session", { ms: 540_001 }), `10 min left${TITLE_SUFFIX}`);
  assert.equal(documentTitle("session", { ms: 1 }), `1 min left${TITLE_SUFFIX}`);
  assert.equal(documentTitle("session", { ms: 540_001, paused: true }), `Paused · 10 min left${TITLE_SUFFIX}`);
  assert.equal(documentTitle("session", { timed: false }), `Untimed session${TITLE_SUFFIX}`);
  assert.equal(documentTitle("time-up"), `Time is up${TITLE_SUFFIX}`);
  assert.equal(documentTitle("finish"), `Session complete${TITLE_SUFFIX}`);
  assert.equal(documentTitle("welcome"), APP_TITLE);
  assert.equal(APP_TITLE, "Amazing Interview Prep · Practice Studio");
});

test("leaveHint describes what happens to the clock", () => {
  const timed = createSession({ track: "coding", level: "Senior", cases, attempt: 0, now: 1000 });
  const untimed = createSession({ track: "coding", level: "Senior", cases, attempt: 0, now: 1000, timed: false });
  assert.equal(leaveHint(untimed, 2000), "Practice time stops");
  assert.equal(leaveHint(timed, 2000), "Clock keeps running");
  assert.equal(leaveHint(pauseClock(timed, 2000), 3000), "Clock paused");
  assert.equal(leaveHint(timed, timed.deadlineAt + 1), "Time is up");
});

test("notesFileName builds a safe dated name", () => {
  const at = Date.UTC(2026, 11, 15, 9);
  assert.equal(notesFileName({ track: "coding", level: "Mid-level", startedAt: at }),
    "interview-notes-coding-mid-level-2026-12-15.md");
  assert.equal(notesFileName({ track: "coding", level: "Senior / Staff", startedAt: at }),
    "interview-notes-coding-senior-staff-2026-12-15.md");
  assert.equal(notesFileName({ track: "coding", level: "Senior" }),
    "interview-notes-coding-senior-undated.md");
});
