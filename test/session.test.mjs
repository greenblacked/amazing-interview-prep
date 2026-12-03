import test from "node:test";
import assert from "node:assert/strict";
import {
  createSession,
  remainingMs,
  SESSION_MINUTES,
  QUESTION_MINUTES,
  APP_TITLE,
  WARNING_MINUTES,
  warningThreshold,
  warningText,
  formatDuration,
  documentTitle,
  resumableSessions,
  notesMarkdown,
  notesFileName,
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

test("warns once at ten, five and one minute and never at the start or after the end", () => {
  assert.deepEqual(WARNING_MINUTES, [10, 5, 1]);
  assert.equal(warningThreshold(120 * 60_000), null);
  assert.equal(warningThreshold(10 * 60_000 + 1), null);
  assert.equal(warningThreshold(10 * 60_000), 10);
  assert.equal(warningThreshold(9 * 60_000), 10);
  assert.equal(warningThreshold(5 * 60_000 + 1), 10);
  assert.equal(warningThreshold(5 * 60_000), 5);
  assert.equal(warningThreshold(61_000), 5);
  assert.equal(warningThreshold(60_000), 1);
  assert.equal(warningThreshold(1), 1);
  assert.equal(warningThreshold(0), null);
  assert.equal(warningThreshold(-5), null);
  assert.equal(warningText(10), "Less than 10 minutes left. Start wrapping up your current answer.");
  assert.equal(warningText(5), "Less than 5 minutes left.");
  assert.equal(warningText(1), "Less than 1 minute left. Finish your current thought.");
  assert.equal(warningText(null), "");
  const seen = [];
  for (let ms = 12 * 60_000; ms >= 0; ms -= 1000) {
    const threshold = warningThreshold(ms);
    if (threshold !== null && seen.at(-1) !== threshold) seen.push(threshold);
  }
  assert.deepEqual(seen, [10, 5, 1]);
});

test("formats time left and the document title", () => {
  assert.equal(formatDuration(120 * 60_000), "2h");
  assert.equal(formatDuration(72 * 60_000), "1h 12m");
  assert.equal(formatDuration(61 * 60_000), "1h 1m");
  assert.equal(formatDuration(10 * 60_000), "10m");
  assert.equal(formatDuration(59_001), "1m");
  assert.equal(formatDuration(1), "1m");
  assert.equal(formatDuration(0), "0m");
  assert.equal(formatDuration(-1), "0m");
  assert.equal(documentTitle("session", 72 * 60_000), "1h 12m left · Amazing Interview Prep");
  assert.equal(documentTitle("time-up"), "Time is up · Amazing Interview Prep");
  assert.equal(documentTitle("finish"), "Session complete · Amazing Interview Prep");
  assert.equal(documentTitle("welcome"), APP_TITLE);
  assert.equal(APP_TITLE, "Amazing Interview Prep — Practice Studio");
});

test("lists only unfinished sessions with time left, newest first", () => {
  const make = (track, now) => createSession({ track, level: "Senior", cases, now });
  const oldest = make("coding", 1000);
  const middle = make("sql", 5000);
  const finished = make("ai-coding", 9000);
  finished.status = "complete";
  const expired = make("system-design", 0);
  const entries = [
    { key: "coding:Senior", session: oldest },
    { key: "sql:Senior", session: middle },
    { key: "ai-coding:Senior", session: finished },
  ];
  const listed = resumableSessions(entries, 6000);
  assert.deepEqual(listed.map(entry => entry.key), ["sql:Senior", "coding:Senior"]);
  assert.equal(entries.length, 3);
  const expiredEntry = { key: "system-design:Senior", session: expired };
  assert.deepEqual(resumableSessions([expiredEntry], 6000), [expiredEntry]);
  assert.deepEqual(resumableSessions([expiredEntry], expired.deadlineAt + 1), []);
});

test("exports notes as readable markdown", () => {
  const session = createSession({
    track: "coding",
    level: "Mid-level",
    cases,
    now: Date.UTC(2026, 11, 3, 14, 5),
  });
  session.questions[0].notes = "  First idea  ";
  session.questions[0].selfReview = { confidence: "strong", strengths: "Clear plan", improve: "" };
  session.questions[0].reviewed = true;
  const md = notesMarkdown(session, { trackName: "Coding" });
  assert.ok(md.startsWith(
    "# Interview notes: Coding, Mid-level\n\n- Session: 01\n- Started: 2026-12-03 14:05 UTC\n- Status: In progress",
  ));
  assert.ok(md.includes(`## 1. ${session.questions[0].title}`));
  assert.ok(md.includes("### Your notes\n\nFirst idea"));
  assert.ok(md.includes("- How it felt: I felt strong and clear"));
  assert.ok(md.includes("- What to improve: Not recorded"));
  assert.ok(md.includes("- Reviewed: yes"));
  assert.equal(md.match(/^## /gm).length, 12);
  assert.ok(md.includes("_No notes._"));
  assert.ok(md.endsWith("\n") && !md.endsWith("\n\n"));
  session.status = "complete";
  session.expired = true;
  assert.ok(notesMarkdown(session).includes("- Status: Ended when time ran out"));
  assert.ok(notesMarkdown(session).startsWith("# Interview notes: coding, Mid-level"));
  assert.equal(notesFileName(session), "interview-notes-coding-mid-level-2026-12-03.md");
});
