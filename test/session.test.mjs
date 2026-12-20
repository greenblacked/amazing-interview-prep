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
  SESSION_MINUTES,
  QUESTION_MINUTES,
} from "../public/session.mjs";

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
