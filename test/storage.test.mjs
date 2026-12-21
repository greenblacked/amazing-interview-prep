import test from "node:test";
import assert from "node:assert/strict";
import {
  readRecord, writeRecord, readHistory, appendHistory, HISTORY_LIMIT, HISTORY_KEY,
  ATTEMPT_PREFIX, ARCHIVE_LIMIT, attemptKey, hasAttempt, readAttempt, archiveAttempt,
  deleteAttempt, ensureArchived, listAttempts,
  RECORD_PREFIX, LAST_ACTIVE_KEY, persistRecord, readLastActive, writeLastActive,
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

function fullStorage({ failAttempt = false, failHistory = false } = {}) {
  const records = new Map();
  return {
    records,
    getItem: key => records.get(key) ?? null,
    setItem(key, value) {
      if (failAttempt && key.startsWith(ATTEMPT_PREFIX)) throw new Error("quota");
      if (failHistory && key === HISTORY_KEY) throw new Error("quota");
      records.set(key, value);
    },
    removeItem: key => { records.delete(key); },
  };
}

const done = (id, extra = {}) => ({
  id, track: "coding", level: "Senior", attempt: 0, status: "complete", finishedAt: 100,
  deadlineAt: 1000, currentIndex: 0, questions: [{ notes: "n" }], ...extra,
});
const entryOf = (session, extra = {}) => ({
  id: session.id, track: session.track, level: session.level, attempt: session.attempt,
  finishedAt: session.finishedAt, ...extra,
});
const attemptKeys = storage => [...storage.records.keys()].filter(k => k.startsWith(ATTEMPT_PREFIX));

test("untimed and paused sessions are valid records", () => {
  const storage = fullStorage();
  const put = session => storage.setItem("interview:session:u", JSON.stringify({ session, nextAttempt: 1 }));
  put({ timed: false, deadlineAt: null, questions: [{}] });
  const untimed = readRecord(storage, "u").session;
  assert.equal(untimed.timed, false);
  assert.equal(untimed.deadlineAt, null);
  put({ timed: false, deadlineAt: 5000, pausedAt: 1, pausedRemainingMs: 2, questions: [{}] });
  const cleared = readRecord(storage, "u").session;
  assert.equal(cleared.deadlineAt, null);
  assert.equal(cleared.pausedAt, null);
  assert.equal(cleared.pausedRemainingMs, null);
  put({ timed: true, deadlineAt: null, questions: [{}] });
  assert.equal(readRecord(storage, "u").session, undefined);
  put({ deadlineAt: 1000, pausedAt: 50, pausedRemainingMs: 300, pausedTotalMs: 7, questions: [{}] });
  const paused = readRecord(storage, "u").session;
  assert.equal(paused.pausedAt, 50);
  assert.equal(paused.pausedRemainingMs, 300);
  assert.equal(paused.pausedTotalMs, 7);
});

test("invalid pause fields are repaired and legacy sessions gain no keys", () => {
  const storage = fullStorage();
  const read = session => {
    storage.setItem("interview:session:p", JSON.stringify({ session, nextAttempt: 1 }));
    return readRecord(storage, "p").session;
  };
  const base = { deadlineAt: 1000, questions: [{}] };
  for (const bad of [
    { pausedAt: 5 },
    { pausedRemainingMs: 5 },
    { pausedAt: 5, pausedRemainingMs: -1 },
    { pausedAt: "5", pausedRemainingMs: 5 },
    { pausedAt: 5, pausedRemainingMs: "5" },
  ]) {
    const session = read({ ...base, ...bad });
    assert.equal(session.pausedAt, null, JSON.stringify(bad));
    assert.equal(session.pausedRemainingMs, null, JSON.stringify(bad));
  }
  assert.equal(read({ ...base, durationMs: 500, pausedAt: 5, pausedRemainingMs: 900 }).pausedRemainingMs, 500);
  assert.equal(read({ ...base, pausedAt: 5, pausedRemainingMs: 900 }).pausedRemainingMs, 900);
  for (const bad of [-3, "x", null, NaN]) {
    assert.equal(read({ ...base, pausedTotalMs: bad }).pausedTotalMs, 0, String(bad));
  }
  assert.equal("timed" in read({ ...base, timed: "no" }), false);
  const legacy = read(base);
  for (const key of ["timed", "pausedAt", "pausedRemainingMs", "pausedTotalMs"]) {
    assert.equal(key in legacy, false, key);
  }
});

test("archiveAttempt stores a snapshot and marks the history entry archived", () => {
  const storage = fullStorage();
  const session = done("a1");
  const { archived, list } = archiveAttempt(storage, session, entryOf(session));
  assert.equal(archived, true);
  assert.equal(attemptKey("a1"), "interview:attempt:a1");
  assert.equal(JSON.parse(storage.records.get("interview:attempt:a1")).v, 1);
  assert.equal(hasAttempt(storage, "a1"), true);
  assert.equal(hasAttempt(storage, "nope"), false);
  assert.deepEqual(readAttempt(storage, "a1").questions, [{ notes: "n" }]);
  assert.equal(list.at(-1).archived, true);
  assert.equal(readHistory(storage).at(-1).archived, true);
});

test("readAttempt rejects in-progress, mismatched and corrupt snapshots", () => {
  const storage = fullStorage();
  const put = (id, value) => storage.setItem(attemptKey(id), typeof value === "string" ? value : JSON.stringify(value));
  put("run", { v: 1, session: done("run", { status: "in-progress" }) });
  put("mix", { v: 1, session: done("other") });
  put("bad", "{not json");
  put("nul", "null");
  put("empty", { v: 1, session: done("empty", { questions: [] }) });
  for (const id of ["run", "mix", "bad", "nul", "empty", "missing"]) {
    assert.equal(readAttempt(storage, id), undefined, id);
  }
  put("fix", { v: 1, session: done("fix", { currentIndex: 9 }) });
  assert.equal(readAttempt(storage, "fix").currentIndex, 0);
  put("free", { v: 1, session: done("free", { timed: false, deadlineAt: null }) });
  assert.equal(readAttempt(storage, "free").timed, false);
});

test("archiveAttempt keeps full notes for only the newest ten attempts of a pair", () => {
  const storage = fullStorage();
  const other = done("o1", { track: "sql" });
  archiveAttempt(storage, other, entryOf(other));
  for (let i = 1; i <= 12; i += 1) {
    const s = done("c" + i, { attempt: i, finishedAt: i });
    archiveAttempt(storage, s, entryOf(s));
  }
  const list = readHistory(storage);
  assert.equal(ARCHIVE_LIMIT, 10);
  assert.equal(list.find(e => e.id === "c1").archived, false);
  assert.equal(list.find(e => e.id === "c2").archived, false);
  for (let i = 3; i <= 12; i += 1) assert.equal(list.find(e => e.id === "c" + i).archived, true, "c" + i);
  assert.deepEqual(attemptKeys(storage).sort(), [
    ...Array.from({ length: 10 }, (_, i) => attemptKey("c" + (i + 3))), attemptKey("o1"),
  ].sort());
  assert.equal(list.find(e => e.id === "o1").archived, true);
  assert.equal(list.length, 13);
});

test("appendHistory drops the snapshot of an entry pushed past the history cap", () => {
  for (const storage of [fullStorage(), memoryStorage()]) {
    for (let i = 0; i < HISTORY_LIMIT; i += 1) {
      appendHistory(storage, { id: "e" + i, track: "coding", level: "Junior", archived: i === 0 });
    }
    storage.setItem(attemptKey("e0"), "{}");
    const list = appendHistory(storage, { id: "new", track: "coding", level: "Junior" });
    assert.equal(list.length, HISTORY_LIMIT);
    assert.equal(list.some(e => e.id === "e0"), false);
    if (storage.removeItem) assert.equal(hasAttempt(storage, "e0"), false);
    else assert.equal(hasAttempt(storage, "e0"), true);
  }
});

test("a replaced entry with the same id keeps its snapshot", () => {
  const storage = fullStorage();
  const s = done("same");
  archiveAttempt(storage, s, entryOf(s));
  appendHistory(storage, { ...entryOf(s), total: 9, archived: true });
  assert.equal(hasAttempt(storage, "same"), true);
  assert.equal(readHistory(storage).length, 1);
});

test("a full snapshot write still records the attempt as summary-only", () => {
  const storage = fullStorage({ failAttempt: true });
  const s = done("q1");
  const { archived, list } = archiveAttempt(storage, s, entryOf(s));
  assert.equal(archived, false);
  assert.equal(list.at(-1).archived, false);
  assert.equal(readHistory(storage).at(-1).id, "q1");
  assert.deepEqual(attemptKeys(storage), []);
  const live = done("q2", { status: "in-progress" });
  assert.equal(archiveAttempt(fullStorage(), live, entryOf(live)).archived, false);
  assert.equal(archiveAttempt(fullStorage(), { status: "complete" }, { track: "a", level: "b" }).archived, false);
});

test("a failed history write throws and removes the snapshot", () => {
  const storage = fullStorage({ failHistory: true });
  const s = done("h1");
  assert.throws(() => archiveAttempt(storage, s, entryOf(s)), /quota/);
  assert.deepEqual(attemptKeys(storage), []);
});

test("deleteAttempt removes the snapshot and entry and clears the matching live record", () => {
  const storage = fullStorage();
  const s = done("d1", { attempt: 4 });
  archiveAttempt(storage, s, entryOf(s));
  const keep = done("d2", { attempt: 5, finishedAt: 200 });
  archiveAttempt(storage, keep, entryOf(keep));
  storage.setItem("interview:session:coding:Senior", JSON.stringify({ session: s, nextAttempt: 9 }));
  const list = deleteAttempt(storage, "d1");
  assert.deepEqual(list.map(e => e.id), ["d2"]);
  assert.deepEqual(readHistory(storage).map(e => e.id), ["d2"]);
  assert.equal(hasAttempt(storage, "d1"), false);
  assert.equal(hasAttempt(storage, "d2"), true);
  assert.deepEqual(JSON.parse(storage.records.get("interview:session:coding:Senior")), { nextAttempt: 9 });
  assert.deepEqual(readRecord(storage, "coding:Senior"), { session: undefined, nextAttempt: 9 });
});

test("deleteAttempt leaves a live record with another session id alone", () => {
  const storage = fullStorage();
  const old = done("d1");
  archiveAttempt(storage, old, entryOf(old));
  const key = "interview:session:coding:Senior";
  const record = JSON.stringify({ session: done("newer", { attempt: 2 }), nextAttempt: 3 });
  storage.setItem(key, record);
  deleteAttempt(storage, "d1");
  assert.equal(storage.records.get(key), record);
  storage.setItem(key, "{broken");
  const again = done("d3");
  archiveAttempt(storage, again, entryOf(again));
  deleteAttempt(storage, "d3");
  assert.equal(storage.records.get(key), "{broken");
});

test("deleteAttempt falls back to the session attempt for the counter and works without an entry", () => {
  const storage = fullStorage();
  const s = done("d4", { attempt: 6 });
  storage.setItem(attemptKey("d4"), JSON.stringify({ v: 1, session: s }));
  storage.setItem("interview:session:coding:Senior", JSON.stringify({ session: s }));
  assert.deepEqual(deleteAttempt(storage, "d4"), []);
  assert.equal(hasAttempt(storage, "d4"), false);
  assert.deepEqual(JSON.parse(storage.records.get("interview:session:coding:Senior")), { nextAttempt: 7 });
  assert.deepEqual(deleteAttempt(storage, "ghost"), []);
});

test("deleteAttempt clears a finished session that only lives in the legacy store", () => {
  const storage = fullStorage();
  const s = done("l1", { attempt: 2 });
  archiveAttempt(storage, s, entryOf(s));
  storage.setItem("amazing-interview-prep:v1", JSON.stringify({
    attempts: { "coding:Senior": 5 }, sessions: { "coding:Senior": s },
  }));
  assert.equal(readRecord(storage, "coding:Senior").session?.id, "l1");
  deleteAttempt(storage, "l1");
  assert.deepEqual(JSON.parse(storage.records.get("interview:session:coding:Senior")), { nextAttempt: 5 });
  assert.deepEqual(readRecord(storage, "coding:Senior"), { session: undefined, nextAttempt: 5 });
  assert.equal(ensureArchived(storage, "coding:Senior", entryOf), "none");
  assert.equal(hasAttempt(storage, "l1"), false);
  assert.deepEqual(readHistory(storage), []);
});

test("deleteAttempt leaves a legacy session with another id and falls back to its attempt", () => {
  const storage = fullStorage();
  const old = done("l2");
  archiveAttempt(storage, old, entryOf(old));
  const legacy = JSON.stringify({ sessions: { "coding:Senior": done("other") } });
  storage.setItem("amazing-interview-prep:v1", legacy);
  deleteAttempt(storage, "l2");
  assert.equal(storage.records.has("interview:session:coding:Senior"), false);
  assert.equal(storage.records.get("amazing-interview-prep:v1"), legacy);
  const s = done("l3", { attempt: 6 });
  archiveAttempt(storage, s, entryOf(s));
  storage.setItem("amazing-interview-prep:v1", JSON.stringify({ sessions: { "coding:Senior": s } }));
  deleteAttempt(storage, "l3");
  assert.deepEqual(JSON.parse(storage.records.get("interview:session:coding:Senior")), { nextAttempt: 7 });
  storage.records.delete("interview:session:coding:Senior");
  storage.setItem("amazing-interview-prep:v1", "{broken");
  const again = done("l4");
  archiveAttempt(storage, again, entryOf(again));
  assert.doesNotThrow(() => deleteAttempt(storage, "l4"));
});

test("deleteAttempt keeps the snapshot and the entry when the history cannot be written", () => {
  const storage = fullStorage();
  const s = done("k1");
  archiveAttempt(storage, s, entryOf(s));
  const live = JSON.stringify({ session: s, nextAttempt: 1 });
  storage.setItem("interview:session:coding:Senior", live);
  const failing = { ...storage, setItem(key, value) {
    if (key === HISTORY_KEY) throw new Error("quota");
    storage.setItem(key, value);
  } };
  assert.throws(() => deleteAttempt(failing, "k1"), /quota/);
  assert.equal(hasAttempt(storage, "k1"), true);
  assert.deepEqual(readHistory(storage).map(e => e.id), ["k1"]);
  assert.equal(readHistory(storage)[0].archived, true);
  assert.equal(storage.records.get("interview:session:coding:Senior"), live);
});

test("ensureArchived reports nothing to do, a missing id and a full store", () => {
  const storage = fullStorage();
  const make = session => entryOf(session);
  assert.equal(ensureArchived(storage, "coding:Senior", make), "none");
  writeRecord(storage, "coding:Senior", done("r1", { status: "in-progress" }));
  assert.equal(ensureArchived(storage, "coding:Senior", make), "none");
  const noId = done("x");
  delete noId.id;
  writeRecord(storage, "coding:Senior", noId);
  assert.equal(ensureArchived(storage, "coding:Senior", make), "failed");
  const full = fullStorage({ failAttempt: true });
  writeRecord(full, "coding:Senior", done("r2"));
  assert.equal(ensureArchived(full, "coding:Senior", make), "failed");
  assert.deepEqual(readHistory(full), []);
});

test("ensureArchived marks an existing entry in place or appends a missing one", () => {
  const storage = fullStorage();
  const s = done("m1");
  const other = done("m2", { finishedAt: 300 });
  appendHistory(storage, entryOf(s, { archived: false, total: 12 }));
  appendHistory(storage, entryOf(other, { archived: false }));
  writeRecord(storage, "coding:Senior", s);
  assert.equal(ensureArchived(storage, "coding:Senior", () => assert.fail("not called")), "archived");
  assert.deepEqual(readHistory(storage).map(e => [e.id, e.archived]), [["m1", true], ["m2", false]]);
  assert.equal(readHistory(storage)[0].total, 12);
  assert.equal(hasAttempt(storage, "m1"), true);

  const fresh = fullStorage();
  writeRecord(fresh, "coding:Senior", s);
  assert.equal(ensureArchived(fresh, "coding:Senior", entryOf), "archived");
  assert.deepEqual(readHistory(fresh).map(e => [e.id, e.archived]), [["m1", true]]);
});

test("ensureArchived is idempotent and never writes the record", () => {
  const storage = fullStorage();
  writeRecord(storage, "coding:Senior", done("i1"));
  const before = storage.records.get("interview:session:coding:Senior");
  assert.equal(ensureArchived(storage, "coding:Senior", entryOf), "archived");
  assert.equal(ensureArchived(storage, "coding:Senior", entryOf), "archived");
  assert.equal(readHistory(storage).length, 1);
  assert.equal(storage.records.get("interview:session:coding:Senior"), before);
});

test("ensureArchived removes its snapshot when the history cannot be written", () => {
  const storage = fullStorage({ failHistory: true });
  writeRecord(storage, "coding:Senior", done("f1"));
  assert.equal(ensureArchived(storage, "coding:Senior", entryOf), "failed");
  assert.deepEqual(attemptKeys(storage), []);
});

test("listAttempts filters by pair, sorts newest first and defaults archived to false", () => {
  const history = [
    { id: "a", track: "coding", level: "Senior", finishedAt: 10, archived: true },
    { id: "b", track: "coding", level: "Senior", finishedAt: 30 },
    { id: "n", track: "coding", level: "Senior" },
    { id: "c", track: "coding", level: "Senior", finishedAt: 20, archived: "yes" },
    { id: "x", track: "sql", level: "Senior", finishedAt: 99 },
    { id: "y", track: "coding", level: "Junior", finishedAt: 98 },
  ];
  const list = listAttempts(history, "coding", "Senior");
  assert.deepEqual(list.map(e => e.id), ["b", "c", "a", "n"]);
  assert.deepEqual(list.map(e => e.archived), [false, false, true, false]);
  assert.deepEqual(listAttempts(null, "coding", "Senior"), []);
  assert.equal(history[1].archived, undefined);
});

function throwingStorage() {
  return {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("quota"); },
  };
}

const offered = { tracks: ["coding", "sql"], levels: ["Junior", "Senior"] };

test("records live under RECORD_PREFIX", () => {
  const storage = memoryStorage();
  assert.equal(RECORD_PREFIX, "interview:session:");
  writeRecord(storage, "coding:Senior", { attempt: 0, deadlineAt: 1000, questions: [{ notes: "a" }] });
  assert.ok(storage.records.has(RECORD_PREFIX + "coding:Senior"));
});

test("readLastActive returns null for anything unusable and never throws", () => {
  const storage = memoryStorage();
  assert.equal(readLastActive(storage, offered), null);
  for (const bad of ["{", "42", "null", JSON.stringify({ track: "sql" }),
    JSON.stringify({ track: "nope", level: "Junior" }),
    JSON.stringify({ track: "sql", level: "Principal" })]) {
    storage.setItem(LAST_ACTIVE_KEY, bad);
    assert.equal(readLastActive(storage, offered), null, bad);
  }
  assert.equal(readLastActive(throwingStorage(), offered), null);
  assert.equal(readLastActive(null, offered), null);
  assert.equal(readLastActive(undefined, offered), null);
});

test("readLastActive returns the pair and ignores extra fields", () => {
  const storage = memoryStorage();
  storage.setItem(LAST_ACTIVE_KEY, JSON.stringify({ track: "sql", level: "Senior", extra: 1 }));
  assert.deepEqual(readLastActive(storage, offered), { track: "sql", level: "Senior" });
});

test("writeLastActive round-trips and reports failure", () => {
  const storage = memoryStorage();
  assert.equal(writeLastActive(storage, "coding", "Junior"), true);
  assert.deepEqual(JSON.parse(storage.records.get(LAST_ACTIVE_KEY)), { track: "coding", level: "Junior" });
  assert.deepEqual(readLastActive(storage, offered), { track: "coding", level: "Junior" });
  assert.equal(writeLastActive(throwingStorage(), "coding", "Junior"), false);
  assert.equal(writeLastActive(null, "coding", "Junior"), false);
});

test("persistRecord saves without Web Locks and reports a failed write", () => {
  const storage = memoryStorage();
  const session = { attempt: 1, deadlineAt: 1000, questions: [{ notes: "kept" }] };
  assert.equal(persistRecord(storage, "coding:Mid-level", session), true);
  assert.equal(readRecord(storage, "coding:Mid-level").session.questions[0].notes, "kept");
  assert.equal(readRecord(storage, "coding:Mid-level").nextAttempt, 2);
  const blocked = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
  assert.equal(persistRecord(blocked, "coding:Mid-level", session), false);
});

test("an untimed session survives a save and reload and a timed legacy session still needs a deadline", () => {
  const storage = memoryStorage();
  const untimed = { attempt: 0, timed: false, deadlineAt: null, questions: [{}], currentIndex: 0 };
  writeRecord(storage, "coding:Senior", untimed);
  assert.deepEqual(readRecord(storage, "coding:Senior").session, untimed);
  const legacy = memoryStorage();
  writeRecord(legacy, "coding:Senior", { attempt: 0, questions: [{}] });
  assert.equal(readRecord(legacy, "coding:Senior").session, undefined);
  const odd = memoryStorage();
  writeRecord(odd, "coding:Senior", {
    attempt: 0, timed: "no", deadlineAt: 1000, pausedAt: "x", pausedRemainingMs: 5,
    pausedTotalMs: -1, questions: [{}],
  });
  const repaired = readRecord(odd, "coding:Senior").session;
  assert.equal("timed" in repaired, false);
  assert.equal(repaired.pausedAt, null);
  assert.equal(repaired.pausedRemainingMs, null);
  assert.equal(repaired.pausedTotalMs, 0);
});
