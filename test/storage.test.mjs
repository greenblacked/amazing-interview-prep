import test from "node:test";
import assert from "node:assert/strict";
import {
  readRecord, writeRecord, readHistory, appendHistory, HISTORY_LIMIT,
} from "../public/storage.mjs";

test("independent editors preserve both tracks and upgrade legacy notes on save", () => {
  const records = new Map();
  const storage = { getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value) };
  const original = { attempt: 3, deadlineAt: 1000, questions: [{ notes: "original" }] };
  storage.setItem("amazing-interview-prep:v1", JSON.stringify({
    attempts: { coding: 4 }, sessions: { coding: original },
  }));
  const first = readRecord(storage, "coding");
  writeRecord(storage, "sql", { attempt: 0, deadlineAt: 1000, questions: [{ notes: "SQL notes" }] });
  first.session.questions[0].notes = "revised";
  writeRecord(storage, "coding", first.session);
  assert.equal(readRecord(storage, "sql").session.questions[0].notes, "SQL notes");
  assert.equal(readRecord(storage, "coding").session.questions[0].notes, "revised");
  assert.equal(readRecord(storage, "coding").nextAttempt, 4);
});

function memoryStorage() {
  const records = new Map();
  return { records, getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value) };
}

test("readHistory tolerates missing, corrupt and non-array values", () => {
  const storage = memoryStorage();
  assert.deepEqual(readHistory(storage), []);
  storage.setItem("interview:history", "{");
  assert.deepEqual(readHistory(storage), []);
  storage.setItem("interview:history", "{}");
  assert.deepEqual(readHistory(storage), []);
  storage.setItem("interview:history", JSON.stringify([null, 3, { track: "a" }, { track: "a", level: "b" }]));
  assert.deepEqual(readHistory(storage), [{ track: "a", level: "b" }]);
});

test("appendHistory dedupes by id and keeps the newest entries", () => {
  const storage = memoryStorage();
  appendHistory(storage, { id: "x", track: "coding", level: "Junior", total: 1 });
  appendHistory(storage, { id: "x", track: "coding", level: "Junior", total: 2 });
  assert.equal(readHistory(storage).length, 1);
  assert.equal(readHistory(storage)[0].total, 2);
  const capped = memoryStorage();
  for (let i = 0; i < 35; i += 1) appendHistory(capped, { id: "e" + i, track: "coding", level: "Junior" });
  const list = readHistory(capped);
  assert.equal(list.length, HISTORY_LIMIT);
  assert.equal(list[0].id, "e5");
  assert.equal(list.at(-1).id, "e34");
});

test("records keep their key and normalize unusable shapes", () => {
  const storage = memoryStorage();
  writeRecord(storage, "coding:Senior", { attempt: 1, questions: [] });
  assert.ok(storage.records.has("interview:session:coding:Senior"));
  assert.equal(readRecord(storage, "coding:Senior").nextAttempt, 2);

  storage.setItem("interview:session:a", JSON.stringify({ session: { attempt: 1 }, nextAttempt: 2 }));
  assert.deepEqual(readRecord(storage, "a"), { session: undefined, nextAttempt: 2 });
  storage.setItem("interview:session:b", JSON.stringify({ nextAttempt: -1 }));
  assert.equal(readRecord(storage, "b").nextAttempt, 0);
  storage.setItem("interview:session:c", JSON.stringify({ nextAttempt: "3" }));
  assert.equal(readRecord(storage, "c").nextAttempt, 0);
  storage.setItem("interview:session:d", "null");
  assert.deepEqual(readRecord(storage, "d"), { session: undefined, nextAttempt: 0 });
});

test("readRecord rejects malformed sessions and repairs an out-of-range index", () => {
  const storage = memoryStorage();
  const bad = {
    empty: { attempt: 0, deadlineAt: 1000, questions: [] },
    nonObject: { attempt: 0, deadlineAt: 1000, questions: [null] },
    primitive: { attempt: 0, deadlineAt: 1000, questions: [3] },
    noDeadline: { attempt: 0, questions: [{}] },
    badDeadline: { attempt: 0, deadlineAt: "soon", questions: [{}] },
    nullDeadline: { attempt: 0, deadlineAt: null, questions: [{}] },
  };
  for (const [name, session] of Object.entries(bad)) {
    storage.setItem("interview:session:" + name, JSON.stringify({ session, nextAttempt: 2 }));
    const record = readRecord(storage, name);
    assert.equal(record.session, undefined, name);
    assert.equal(record.nextAttempt, 2, name);
  }
  for (const currentIndex of [-1, 5, 1.5, "1", null, undefined]) {
    storage.setItem("interview:session:idx", JSON.stringify({
      session: { attempt: 0, deadlineAt: 1000, currentIndex, questions: [{}, {}] }, nextAttempt: 1,
    }));
    assert.equal(readRecord(storage, "idx").session.currentIndex, 0, String(currentIndex));
  }
  storage.setItem("interview:session:ok", JSON.stringify({
    session: { attempt: 0, deadlineAt: 1000, currentIndex: 1, questions: [{}, {}] }, nextAttempt: 1,
  }));
  assert.equal(readRecord(storage, "ok").session.currentIndex, 1);
});

test("legacy key tolerates an invalid session and odd attempt counts", () => {
  const storage = memoryStorage();
  const legacy = value => storage.setItem("amazing-interview-prep:v1", JSON.stringify(value));
  legacy({ attempts: { coding: 4 }, sessions: { coding: { attempt: 3, questions: [{}] } } });
  const invalid = readRecord(storage, "coding");
  assert.equal(invalid.session, undefined);
  assert.equal(invalid.nextAttempt, 4);

  legacy({ sessions: { coding: { attempt: 0, deadlineAt: 1000, currentIndex: 7, questions: [{}, {}] } } });
  assert.equal(readRecord(storage, "coding").session.currentIndex, 0);

  legacy({ attempts: { coding: -1 } });
  assert.equal(readRecord(storage, "coding").nextAttempt, 0);
  legacy({ attempts: { coding: "4" } });
  assert.equal(readRecord(storage, "coding").nextAttempt, 0);
  legacy({ sessions: {} });
  assert.equal(readRecord(storage, "coding").nextAttempt, 0);
});

test("history is capped per track and level, not overall", () => {
  const storage = memoryStorage();
  for (let i = 1; i <= 5; i += 1) {
    appendHistory(storage, { id: "c" + i, track: "coding", level: "Senior", finishedAt: i });
  }
  let list;
  for (let i = 1; i <= 35; i += 1) {
    list = appendHistory(storage, { id: "e" + i, track: "sql", level: "Junior", finishedAt: 100 + i });
  }
  assert.equal(list.filter(e => e.track === "coding").length, 5);
  const sql = list.filter(e => e.track === "sql");
  assert.equal(sql.length, HISTORY_LIMIT);
  assert.equal(sql[0].id, "e6");
  assert.equal(sql.at(-1).id, "e35");
  assert.deepEqual(list.map(e => e.id), [
    ...["c1", "c2", "c3", "c4", "c5"],
    ...Array.from({ length: 30 }, (_, i) => "e" + (i + 6)),
  ]);
  assert.deepEqual(readHistory(storage), list);
});

test("persistRecord saves without Web Locks and reports a failed write", async () => {
  const { persistRecord } = await import("../public/storage.mjs");
  const storage = memoryStorage();
  const session = { attempt: 1, deadlineAt: 1000, questions: [{ notes: "kept" }] };
  assert.equal(persistRecord(storage, "coding:Mid-level", session), true);
  assert.equal(readRecord(storage, "coding:Mid-level").session.questions[0].notes, "kept");
  assert.equal(readRecord(storage, "coding:Mid-level").nextAttempt, 2);
  const blocked = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
  assert.equal(persistRecord(blocked, "coding:Mid-level", session), false);
});
