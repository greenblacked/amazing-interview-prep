import test from "node:test";
import assert from "node:assert/strict";
import {
  readRecord, writeRecord, readHistory, appendHistory, HISTORY_LIMIT,
} from "../public/storage.mjs";

test("independent editors preserve both tracks and upgrade legacy notes on save", () => {
  const records = new Map();
  const storage = { getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value) };
  const original = { attempt: 3, questions: [{ notes: "original" }] };
  storage.setItem("amazing-interview-prep:v1", JSON.stringify({
    attempts: { coding: 4 }, sessions: { coding: original },
  }));
  const first = readRecord(storage, "coding");
  writeRecord(storage, "sql", { attempt: 0, questions: [{ notes: "SQL notes" }] });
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
