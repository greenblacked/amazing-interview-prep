import assert from "node:assert/strict";
import test from "node:test";
import {
  answerFor,
  discussionRounds,
  examplesFor,
  levels,
  levelSummaries,
  practiceAnswer,
  questions,
  tracks,
} from "../public/bank.mjs";
import { createSession } from "../public/session.mjs";
import { practiceCases } from "../public/practice-cases.mjs";

for (const track of tracks) {
  test(`${track.name} covers all three levels with distinct assignments`, () => {
    const pools = levels.map((level) => questions(track.slug, level));
    assert.equal(pools.length, 3);
    for (const pool of pools) {
      assert.ok(pool.length >= 12);
      assert.equal(new Set(pool.map((item) => item.title)).size, pool.length);
      for (const item of pool) {
        assert.ok(item.prompt.trim() && item.rubric.trim());
        if (item.source)
          assert.equal(new URL(item.source).origin, "https://www.fastprep.io");
      }
    }
    const prompts = pools.flat().map((item) => item.prompt);
    assert.equal(new Set(prompts).size, prompts.length);
  });
}

test("each new practice case has a stable, separately revealed answer at every level", async () => {
  const { practiceAnswer } = await import("../public/bank.mjs");
  const { practiceCases } = await import("../public/practice-cases.mjs");
  for (const [track, cases] of Object.entries(practiceCases)) {
    assert.equal(new Set(cases.map(item => item.id)).size, cases.length);
    for (const level of levels) {
      const pool = questions(track, level);
      for (const item of cases) {
        const question = pool.find(entry => entry.id === item.id);
        assert.ok(question, `${track} / ${level} / ${item.id}`);
        assert.equal(Object.hasOwn(question, "answer"), false);
        assert.ok(practiceAnswer(track, item.id).every(paragraph => paragraph.trim()));
      }
    }
  }
  assert.equal(practiceAnswer("coding", "legacy-question"), undefined);
});

const EM = "engineering-management";

test("every pool item and oral round has a stable, unique id", () => {
  for (const { slug } of tracks) {
    const base = questions(slug, "Mid-level").map(item => item.id);
    assert.ok(base.every(id => typeof id === "string" && id.length > 0), slug);
    assert.equal(new Set(base).size, base.length, slug);
    for (const level of levels)
      assert.deepEqual(questions(slug, level).map(item => item.id), base, `${slug} / ${level}`);
    const rounds = discussionRounds(slug);
    const roundIds = rounds.map(round => round.id);
    assert.equal(new Set(roundIds).size, roundIds.length, slug);
    assert.ok(roundIds.every(id => id.startsWith("oral-")), slug);
    assert.equal(new Set(rounds.map(round => round.title)).size, rounds.length, slug);
    assert.equal(roundIds.filter(id => base.includes(id)).length, 0, slug);
    for (const round of rounds)
      for (const key of ["title", "opening", "followUp", "rubric"])
        assert.ok(round[key].trim(), `${slug} / ${round.id} / ${key}`);
  }
});

test("model answers never appear in the question pools or round lists", () => {
  for (const { slug } of tracks) {
    for (const level of levels)
      for (const item of questions(slug, level))
        assert.equal(Object.hasOwn(item, "answer"), false);
    for (const round of discussionRounds(slug))
      assert.equal(Object.hasOwn(round, "answer"), false);
  }
});

test("every engineering management row has a two-paragraph answer at every level", () => {
  for (const level of levels) {
    const pool = questions(EM, level);
    assert.equal(pool.filter(item => answerFor(EM, item, level)).length, 12, level);
    for (const item of pool) {
      const answer = answerFor(EM, item, level);
      assert.ok(answer, `${level} / ${item.id}`);
      assert.ok(answer.paragraphs.length >= 2, `${level} / ${item.id}`);
      assert.ok(answer.paragraphs.every(paragraph => paragraph.trim() === paragraph && paragraph), item.id);
    }
  }
  const rounds = discussionRounds(EM);
  const withAnswers = rounds.filter(round =>
    answerFor(EM, { roundId: round.id, title: round.title, kind: "Discussion" }, "Mid-level"));
  assert.deepEqual(withAnswers.map(round => round.id), rounds.map(round => round.id));
  assert.equal(withAnswers.length, 12);
});

test("the Strategy round resolves by round id in every session", () => {
  for (const level of levels) {
    const cases = questions(EM, level);
    for (const attempt of [0, 1, 2]) {
      const session = createSession({ track: EM, level, cases, attempt, now: 1000 });
      const spoken = session.questions.filter(item => item.kind !== "Practical");
      assert.ok(spoken.every(item => typeof item.roundId === "string"), `${level} / ${attempt}`);
      const ids = session.questions.map(item => item.id);
      assert.equal(new Set(ids).size, ids.length, `${level} / ${attempt}`);
      for (const item of spoken) {
        const examples = examplesFor(EM, item);
        if (item.roundId !== "oral-strategy") {
          assert.deepEqual(examples, []);
          assert.ok(answerFor(EM, item, level), `${level} / ${item.id}`);
        }
      }
      const discussion = spoken.find(item => item.roundId === "oral-strategy" && item.kind === "Discussion");
      const followUp = spoken.find(item => item.roundId === "oral-strategy" && item.kind === "Follow-up");
      if (!discussion) continue;
      assert.ok(followUp);
      const a = answerFor(EM, discussion, level);
      const b = answerFor(EM, followUp, level);
      assert.ok(a && b);
      assert.notDeepEqual(a.paragraphs, b.paragraphs);
      assert.equal(examplesFor(EM, discussion).length, 3);
      assert.ok(examplesFor(EM, discussion).every(text => typeof text === "string" && text.trim()));
      assert.deepEqual(examplesFor(EM, followUp), []);
    }
  }
});

test("Strategy appears in at least one engineering management interview", () => {
  const seen = new Set();
  for (const attempt of [0, 1, 2]) {
    const session = createSession({
      track: EM, level: "Mid-level", cases: questions(EM, "Mid-level"), attempt, now: 1000 });
    for (const item of session.questions) seen.add(item.roundId);
  }
  assert.ok(seen.has("oral-strategy"));
});

test("answers and examples are copies", () => {
  const item = { roundId: "oral-strategy", kind: "Discussion", title: "Strategy" };
  answerFor(EM, item, "Senior").paragraphs.push("changed");
  examplesFor(EM, item).push("changed");
  assert.equal(answerFor(EM, item, "Senior").paragraphs.includes("changed"), false);
  assert.equal(examplesFor(EM, item).includes("changed"), false);
});

test("sessions saved before ids existed still find their answers", () => {
  const strategyFollowUp = answerFor(
    EM,
    { id: "engineering-management-Senior-3", title: "Strategy follow-up", kind: "Follow-up" },
    "Senior",
  );
  assert.ok(strategyFollowUp);
  const strategy = answerFor(EM, { id: "engineering-management-Senior-2", title: "Strategy", kind: "Discussion" }, "Senior");
  assert.ok(strategy);
  assert.notDeepEqual(strategy.paragraphs, strategyFollowUp.paragraphs);
  assert.equal(examplesFor(EM, { title: "Strategy", kind: "Discussion" }).length, 3);
  const practical = answerFor(
    "coding",
    { id: "coding-Mid-level-9", title: "Round-trip an ordered binary tree", kind: "Practical" },
    "Mid-level",
  );
  assert.deepEqual(practical.paragraphs, practiceAnswer("coding", "tree-round-trip", "Mid-level"));
  const row = answerFor(EM, { id: "engineering-management-Junior-8", title: "Budget reduction" }, "Junior");
  assert.ok(row);
  assert.equal(answerFor("coding", { title: "No such title", kind: "Practical" }, "Junior"), undefined);
  assert.equal(answerFor("coding", { title: "Strategy", kind: "Discussion" }, "Junior"), undefined);
  assert.equal(answerFor("no-such-track", { title: "Strategy", kind: "Discussion" }, "Junior"), undefined);
  assert.equal(answerFor("__proto__", { id: "constructor", title: "toString" }, "constructor"), undefined);
  assert.equal(answerFor("coding", null, "Junior"), undefined);
  assert.equal(answerFor("coding", undefined, "Junior"), undefined);
  assert.deepEqual(examplesFor("no-such-track", null), []);
  assert.deepEqual(examplesFor("no-such-track", { title: "Strategy", kind: "Discussion" }), []);
});

test("practice case answers resolve through answerFor", () => {
  for (const [track, cases] of Object.entries(practiceCases))
    for (const item of cases) {
      const answer = answerFor(track, { id: item.id, title: item.title, kind: "Practical" }, "Senior");
      assert.deepEqual(answer.paragraphs, practiceAnswer(track, item.id, "Senior"));
    }
});

test("level framing gives one distinct summary per level and a different answer per level", () => {
  assert.deepEqual(Object.keys(levelSummaries), levels);
  const summaries = Object.values(levelSummaries);
  assert.ok(summaries.every(text => text.trim()));
  assert.equal(new Set(summaries).size, summaries.length);
  assert.equal(Object.isFrozen(levelSummaries), true);
  const probes = {
    [EM]: { id: "budget-reduction", title: "Budget reduction", kind: "Practical" },
    coding: { id: "tree-round-trip", title: "Round-trip an ordered binary tree", kind: "Practical" },
    sql: { id: "salary-self-join", title: "Compare employee and manager pay", kind: "Practical" },
    "system-design": { id: "fair-typing-race", title: "Run a fair typing race", kind: "Practical" },
    "low-level-design": { id: "configurable-pizza-order", title: "Model a configurable pizza order", kind: "Practical" },
    "ai-coding": { id: "repair-rating-aggregate", title: "Review a generated ratings fix", kind: "Practical" },
  };
  for (const { slug } of tracks) {
    const answers = levels.map(level => answerFor(slug, probes[slug], level));
    for (const answer of answers) {
      assert.ok(answer && answer.paragraphs.length > 0, slug);
      assert.equal(Object.hasOwn(answer, "levelNote"), false, slug);
    }
    const texts = answers.map(answer => answer.paragraphs.join("\n"));
    assert.equal(new Set(texts).size, 3, slug);
  }
  for (const level of levels) {
    const strategy = answerFor(EM, { title: "Strategy", kind: "Discussion" }, level);
    const followUp = answerFor(EM, { title: "Strategy follow-up", kind: "Follow-up" }, level);
    assert.ok(strategy && followUp, level);
    assert.equal(Object.hasOwn(strategy, "levelNote"), false, level);
    assert.equal(Object.hasOwn(followUp, "levelNote"), false, level);
  }
});

test("retired duplicate titles are gone and every track keeps twelve rows and rounds", () => {
  const retired = [
    "Snapshot a service tree",
    "Manager pay gaps",
    "Daily currency exposure",
    "Restartable work",
    "Orders with modifiers",
    "Repair rating edits",
    "Retry a refund",
    "Refund workflows",
    "Rating aggregates",
  ];
  for (const { slug } of tracks) {
    const titles = [
      ...levels.flatMap(level => questions(slug, level).map(item => item.title)),
      ...discussionRounds(slug).map(round => round.title),
    ];
    for (const title of retired) assert.equal(titles.includes(title), false, `${slug} / ${title}`);
    assert.equal(discussionRounds(slug).length, 12, slug);
    assert.equal(questions(slug, "Mid-level").length - (practiceCases[slug]?.length ?? 0), 12, slug);
  }
});

test("titles are unique across a track's bank rows, practice cases and oral rounds", () => {
  for (const { slug } of tracks) {
    const titles = [
      ...questions(slug, "Mid-level").map(item => item.title.toLowerCase()),
      ...discussionRounds(slug).map(round => round.title.toLowerCase()),
    ];
    assert.equal(new Set(titles).size, titles.length, slug);
  }
});
