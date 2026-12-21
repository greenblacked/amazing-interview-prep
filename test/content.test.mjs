import assert from "node:assert/strict";
import test from "node:test";
import {
  discussionRounds,
  levels,
  practiceAnswer,
  questions,
  slugId,
  trackContent,
  tracks,
} from "../public/bank.mjs";
import { practiceCases } from "../public/practice-cases.mjs";
import { createSession } from "../public/session.mjs";

const sortedLevels = [...levels].sort();

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function assertLevels(value, label) {
  assert.ok(isPlainObject(value), `${label} is an object`);
  assert.deepEqual(Object.keys(value).sort(), sortedLevels, `${label} levels`);
}

function assertParagraphs(list, min, max, label) {
  assert.ok(Array.isArray(list), `${label} is an array`);
  assert.ok(list.length >= min && list.length <= max, `${label} has ${list.length} paragraphs`);
  for (const [index, paragraph] of list.entries()) {
    assert.equal(typeof paragraph, "string", `${label} paragraph ${index}`);
    assert.ok(paragraph.length > 0 && paragraph === paragraph.trim(), `${label} paragraph ${index} is trimmed`);
    const words = paragraph.split(/\s+/).length;
    assert.ok(words >= 15 && words <= 130, `${label} paragraph ${index} has ${words} words`);
  }
}

function assertOpenings(openings, label) {
  assertLevels(openings, label);
  const texts = levels.map((level) => openings[level]);
  for (const text of texts) {
    assert.equal(typeof text, "string", label);
    assert.ok(text.length > 0 && text === text.trim() && text.length <= 600, `${label} opening length`);
  }
  assert.equal(new Set(texts).size, levels.length, `${label} openings are pairwise distinct`);
}

for (const track of tracks) {
  const { slug } = track;

  test(`${track.name} content has the expected shape and no orphans`, () => {
    const c = trackContent(slug);
    assert.ok(isPlainObject(c));
    assert.equal(typeof c.complete, "boolean");
    assert.ok(isPlainObject(c.practical));
    assert.ok(isPlainObject(c.oral));

    const practicalIds = new Set(questions(slug, "Junior").map((item) => item.id));
    for (const [id, entry] of Object.entries(c.practical)) {
      assert.ok(practicalIds.has(id), `${slug}: orphan practical id ${id}`);
      assert.deepEqual(Object.keys(entry).sort(), ["answer", "opening"], `${slug}/${id} keys`);
      assertOpenings(entry.opening, `${slug}/${id}`);
      assertLevels(entry.answer, `${slug}/${id} answer`);
      for (const level of levels) assertParagraphs(entry.answer[level], 2, 3, `${slug}/${id}/${level}`);
    }

    const oralIds = new Set(discussionRounds(slug).map(({ title }) => "oral-" + slugId(title)));
    for (const [id, entry] of Object.entries(c.oral)) {
      assert.ok(oralIds.has(id), `${slug}: orphan oral id ${id}`);
      assert.deepEqual(Object.keys(entry).sort(), ["answer", "followUpAnswer", "opening"], `${slug}/${id} keys`);
      assertOpenings(entry.opening, `${slug}/${id}`);
      assertLevels(entry.answer, `${slug}/${id} answer`);
      assertLevels(entry.followUpAnswer, `${slug}/${id} followUpAnswer`);
      for (const level of levels) {
        assertParagraphs(entry.answer[level], 1, 3, `${slug}/${id}/${level} answer`);
        assertParagraphs(entry.followUpAnswer[level], 1, 2, `${slug}/${id}/${level} follow-up`);
      }
    }
  });

  test(`${track.name} ids are unique and never collide with oral ids`, () => {
    const ids = questions(slug, "Junior").map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.every((id) => typeof id === "string" && id && !id.startsWith("oral-")));
    const oral = discussionRounds(slug).map(({ title }) => "oral-" + slugId(title));
    assert.equal(new Set(oral).size, oral.length);
  });

  test(`${track.name} content covers every prompt when marked complete`, () => {
    const c = trackContent(slug);
    if (!c.complete) return;
    for (const level of levels) {
      const pool = questions(slug, level);
      for (const item of pool) {
        assert.ok(Object.hasOwn(c.practical, item.id), `${slug}: missing practical ${item.id}`);
        assert.ok(item.prompt.startsWith(c.practical[item.id].opening[level]), `${slug}/${item.id}/${level} prompt`);
      }
      for (const { title } of discussionRounds(slug, level)) {
        assert.ok(Object.hasOwn(c.oral, "oral-" + slugId(title)), `${slug}: missing oral ${title}`);
      }
      for (let attempt = 0; attempt <= 5; attempt += 1) {
        const session = createSession({ track: slug, level, cases: pool, attempt, now: 0 });
        for (const question of session.questions) {
          const answer = practiceAnswer(slug, question.id, level);
          assert.ok(Array.isArray(answer) && answer.length > 0, `${slug}/${level}/${attempt}: no answer for ${question.id}`);
          if (question.kind === "Discussion") {
            assert.equal(question.prompt, c.oral[question.id].opening[level]);
          }
        }
      }
    }
  });
}

test("practiceAnswer without a level keeps the legacy practice-case behavior", () => {
  assert.deepEqual(practiceAnswer("coding", "tree-round-trip"), practiceCases.coding[0].answer);
  const firstBankTitle = questions("coding", "Junior")[0].title;
  assert.equal(practiceAnswer("coding", slugId(firstBankTitle)), undefined);
  assert.equal(practiceAnswer("coding", "tree-round-trip", "Not a level"), practiceCases.coding[0].answer);
});

test("slugId lowercases, folds accents and joins words with single hyphens", () => {
  assert.equal(slugId("The release nobody owns"), "the-release-nobody-owns");
  assert.equal(slugId("  Top-k ties!  "), "top-k-ties");
  assert.equal(slugId("Café au lait"), "cafe-au-lait");
});
