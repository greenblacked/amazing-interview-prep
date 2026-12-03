import test from "node:test";
import assert from "node:assert/strict";
import {
  RECORD_PREFIX,
  LAST_ACTIVE_KEY,
  readRecord,
  writeRecord,
  saveRecord,
  readLastActive,
  writeLastActive,
  listSessions,
} from "../public/storage.mjs";

function memoryStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: index => [...map.keys()][index] ?? null,
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
  };
}

const broken = {
  get length() { throw new Error("blocked"); },
  key() { throw new Error("blocked"); },
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("blocked"); },
};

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

test("remembers the last active track and level and ignores unknown or corrupt values", () => {
  const allowed = { tracks: ["coding", "sql"], levels: ["Junior", "Mid-level", "Senior"] };
  const storage = memoryStorage();
  assert.equal(writeLastActive(storage, "sql", "Senior"), true);
  assert.deepEqual(readLastActive(storage, allowed), { track: "sql", level: "Senior" });
  assert.doesNotThrow(() => JSON.parse(storage.getItem(LAST_ACTIVE_KEY)));
  storage.setItem(LAST_ACTIVE_KEY, '{"track":"retired","level":"Senior"}');
  assert.equal(readLastActive(storage, allowed), null);
  storage.setItem(LAST_ACTIVE_KEY, '{"track":"sql","level":"Staff"}');
  assert.equal(readLastActive(storage, allowed), null);
  storage.setItem(LAST_ACTIVE_KEY, "not json");
  assert.equal(readLastActive(storage, allowed), null);
  assert.equal(readLastActive(null, allowed), null);
  assert.equal(readLastActive(broken, allowed), null);
  assert.equal(writeLastActive(broken, "sql", "Junior"), false);
  assert.equal(writeLastActive(null, "sql", "Junior"), false);
});

test("saves records without depending on anything but storage and reports failures instead of throwing", () => {
  const storage = memoryStorage();
  const session = { attempt: 1, questions: [] };
  assert.equal(saveRecord(storage, "coding:Senior", session), true);
  const record = readRecord(storage, "coding:Senior");
  assert.deepEqual(record.session, session);
  assert.equal(record.nextAttempt, 2);
  assert.equal(saveRecord(broken, "coding:Senior", session), false);
  assert.equal(saveRecord(null, "coding:Senior", session), false);
  const full = {
    ...memoryStorage(),
    setItem() {
      const error = new Error("The quota has been exceeded.");
      error.name = "QuotaExceededError";
      throw error;
    },
  };
  assert.equal(saveRecord(full, "coding:Senior", session), false);
});

test("lists every saved session once, preferring current records over legacy ones", () => {
  const storage = memoryStorage();
  writeRecord(storage, "coding:Senior", { attempt: 0, marker: "new" });
  writeRecord(storage, "sql:Junior", { attempt: 0, marker: "sql" });
  storage.setItem("amazing-interview-prep:v1", JSON.stringify({
    sessions: {
      "coding:Senior": { marker: "old" },
      "ai-coding:Junior": { marker: "legacy" },
    },
  }));
  storage.setItem(RECORD_PREFIX + "broken:Junior", "{");
  storage.setItem("theme", "x");
  const entries = listSessions(storage);
  assert.deepEqual(entries.map(entry => entry.key).sort(),
    ["ai-coding:Junior", "coding:Senior", "sql:Junior"]);
  assert.equal(entries.find(entry => entry.key === "coding:Senior").session.marker, "new");
  assert.deepEqual(listSessions(broken), []);
  assert.deepEqual(listSessions(null), []);
});
