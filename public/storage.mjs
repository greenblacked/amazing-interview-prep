// Each track and level owns one record. Legacy sessions migrate on their next save.
export const HISTORY_KEY = "interview:history";
// Most recent entries kept per track and level.
export const HISTORY_LIMIT = 30;
// Finished sessions are stored whole under their own key, so each can be reopened later.
export const ATTEMPT_PREFIX = "interview:attempt:";
// Most recent full snapshots kept per track and level; older attempts keep only their summary.
export const ARCHIVE_LIMIT = 10;
// Live session records are stored one per track and level under this prefix.
export const RECORD_PREFIX = "interview:session:";
// The track and level that were last open, so the welcome screen can offer them again.
export const LAST_ACTIVE_KEY = "interview:last";

function validSession(session) {
  if (!session || typeof session !== "object" || !Array.isArray(session.questions)) return false;
  if (session.questions.length === 0) return false;
  if (!session.questions.every(q => q && typeof q === "object")) return false;
  return session.timed === false || Number.isFinite(session.deadlineAt);
}

/** Repairs a valid session in place. Keys a legacy session never had are not added. */
function repairSession(session) {
  if (!(Number.isInteger(session.currentIndex)
    && session.currentIndex >= 0 && session.currentIndex < session.questions.length)) {
    session.currentIndex = 0;
  }
  if ("timed" in session && typeof session.timed !== "boolean") delete session.timed;
  if (session.timed === false) {
    if ("deadlineAt" in session) session.deadlineAt = null;
    if ("pausedAt" in session) session.pausedAt = null;
    if ("pausedRemainingMs" in session) session.pausedRemainingMs = null;
  } else if ("pausedAt" in session || "pausedRemainingMs" in session) {
    if (Number.isFinite(session.pausedAt) && Number.isFinite(session.pausedRemainingMs)
      && session.pausedRemainingMs >= 0) {
      if (Number.isFinite(session.durationMs)) {
        session.pausedRemainingMs = Math.min(session.pausedRemainingMs, session.durationMs);
      }
    } else {
      session.pausedAt = null;
      session.pausedRemainingMs = null;
    }
  }
  if ("pausedTotalMs" in session
    && !(Number.isFinite(session.pausedTotalMs) && session.pausedTotalMs >= 0)) {
    session.pausedTotalMs = 0;
  }
}

function normalize(record) {
  const session = record?.session;
  const valid = validSession(session);
  if (valid) repairSession(session);
  return {
    session: valid ? session : undefined,
    nextAttempt: Number.isInteger(record?.nextAttempt) && record.nextAttempt >= 0
      ? record.nextAttempt : 0,
  };
}

export function readRecord(storage, key) {
  const saved = storage.getItem(RECORD_PREFIX + key);
  if (saved) return normalize(JSON.parse(saved));
  const legacy = JSON.parse(storage.getItem("amazing-interview-prep:v1") || "{}");
  return normalize({ session: legacy?.sessions?.[key], nextAttempt: legacy?.attempts?.[key] ?? 0 });
}

export function writeRecord(storage, key, session) {
  storage.setItem(RECORD_PREFIX + key, JSON.stringify({
    session, nextAttempt: session.attempt + 1,
  }));
}

export function readHistory(storage) {
  try {
    const list = JSON.parse(storage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(list)
      ? list.filter(e => e && typeof e === "object"
        && typeof e.track === "string" && typeof e.level === "string")
      : [];
  } catch {
    return [];
  }
}

const pairOf = e => `${e.track}:${e.level}`;

/** Removes a snapshot key; a missing removeItem or a failure leaves it for the next prune. */
function removeSnapshot(storage, id) {
  if (typeof id !== "string") return;
  try {
    storage.removeItem?.(attemptKey(id));
  } catch {
    // Nothing to do: a stray snapshot is harmless and is never listed.
  }
}

export function attemptKey(id) {
  return ATTEMPT_PREFIX + id;
}

export function hasAttempt(storage, id) {
  try {
    return storage.getItem(attemptKey(id)) !== null;
  } catch {
    return false;
  }
}

/** The finished session stored for an attempt, or undefined when it is missing or unusable. */
export function readAttempt(storage, id) {
  try {
    const parsed = JSON.parse(storage.getItem(attemptKey(id)) ?? "null");
    const session = parsed?.session;
    if (!validSession(session) || session.status !== "complete" || session.id !== id) return undefined;
    repairSession(session);
    return session;
  } catch {
    return undefined;
  }
}

export function appendHistory(storage, entry) {
  const list = readHistory(storage)
    .filter(e => typeof entry.id !== "string" || e.id !== entry.id);
  list.push(entry);
  const counts = new Map();
  const kept = [];
  const dropped = [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const key = pairOf(list[i]);
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    if (n <= HISTORY_LIMIT) kept.push(list[i]);
    else dropped.push(list[i]);
  }
  const capped = kept.reverse();
  storage.setItem(HISTORY_KEY, JSON.stringify(capped));
  for (const e of dropped) if (e.archived === true) removeSnapshot(storage, e.id);
  return capped;
}

/**
 * Keeps full snapshots for only the newest ARCHIVE_LIMIT attempts of each track and level.
 * Older entries stay in the history as summaries. Returns the list in effect afterwards.
 */
function pruneArchive(storage, list) {
  const counts = new Map();
  const demote = new Set();
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i].archived !== true) continue;
    const key = pairOf(list[i]);
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    if (n > ARCHIVE_LIMIT) demote.add(i);
  }
  if (demote.size === 0) return list;
  const next = list.map((e, i) => (demote.has(i) ? { ...e, archived: false } : e));
  try {
    storage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    return list;
  }
  for (const i of demote) removeSnapshot(storage, list[i].id);
  return next;
}

/**
 * Stores a finished session whole and adds its summary to the history.
 * Throws only when the history write fails; a failed snapshot just leaves the entry summary-only.
 */
export function archiveAttempt(storage, session, entry) {
  const id = session?.id;
  let archived = false;
  if (typeof id === "string" && session.status === "complete") {
    try {
      storage.setItem(attemptKey(id), JSON.stringify({ v: 1, session }));
      archived = true;
    } catch {
      archived = false;
    }
  }
  let list;
  try {
    list = appendHistory(storage, { ...entry, archived });
  } catch (error) {
    if (archived) removeSnapshot(storage, id);
    throw error;
  }
  return { archived, list: pruneArchive(storage, list) };
}

/** Counter to keep when the session with this id is dropped from a record. */
function counterAfter(nextAttempt, attempt) {
  if (Number.isInteger(nextAttempt) && nextAttempt >= 0) return nextAttempt;
  return Number.isInteger(attempt) && attempt >= 0 ? attempt + 1 : 0;
}

/**
 * Removes an attempt from the history and storage, and clears the live record if it holds it.
 * The history is written first, so a failed write throws before any notes are lost.
 */
export function deleteAttempt(storage, id) {
  const list = readHistory(storage);
  const entry = list.find(e => e.id === id);
  const snapshot = readAttempt(storage, id);
  const next = list.filter(e => e.id !== id);
  storage.setItem(HISTORY_KEY, JSON.stringify(next));
  removeSnapshot(storage, id);
  const track = entry?.track ?? snapshot?.track;
  const level = entry?.level ?? snapshot?.level;
  if (typeof track === "string" && typeof level === "string") {
    const pair = `${track}:${level}`;
    const key = RECORD_PREFIX + pair;
    try {
      const saved = storage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.session?.id === id) {
          storage.setItem(key, JSON.stringify({
            nextAttempt: counterAfter(parsed.nextAttempt, parsed.session.attempt),
          }));
        }
      } else {
        // readRecord falls back to the legacy store when the new key is absent, so clear it there too.
        const legacy = JSON.parse(storage.getItem("amazing-interview-prep:v1") || "{}");
        const held = legacy?.sessions?.[pair];
        if (held?.id === id) {
          storage.setItem(key, JSON.stringify({
            nextAttempt: counterAfter(legacy?.attempts?.[pair], held.attempt),
          }));
        }
      }
    } catch {
      // An unreadable record is left as it is.
    }
  }
  return next;
}

/**
 * Makes sure a complete session in the record has a snapshot and a history entry.
 * Returns "none" (nothing to archive), "archived" or "failed". Never writes the record.
 */
export function ensureArchived(storage, key, makeEntry) {
  let session;
  try {
    session = readRecord(storage, key).session;
  } catch {
    return "none";
  }
  if (!session || session.status !== "complete") return "none";
  const id = session.id;
  if (typeof id !== "string") return "failed";
  if (hasAttempt(storage, id)) return "archived";
  try {
    storage.setItem(attemptKey(id), JSON.stringify({ v: 1, session }));
  } catch {
    return "failed";
  }
  try {
    const history = readHistory(storage);
    const at = history.findIndex(e => e.id === id);
    let list;
    if (at >= 0) {
      list = history.map((e, i) => (i === at ? { ...e, archived: true } : e));
      storage.setItem(HISTORY_KEY, JSON.stringify(list));
    } else {
      list = appendHistory(storage, { ...makeEntry(session), archived: true });
    }
    pruneArchive(storage, list);
  } catch {
    removeSnapshot(storage, id);
    return "failed";
  }
  return "archived";
}

/** Attempts for one track and level, newest first; entries without a finish time come last. */
export function listAttempts(history, track, level) {
  return (Array.isArray(history) ? history : [])
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e && e.track === track && e.level === level)
    .sort((a, b) => {
      const fa = Number.isFinite(a.e.finishedAt);
      const fb = Number.isFinite(b.e.finishedAt);
      if (fa && fb && a.e.finishedAt !== b.e.finishedAt) return b.e.finishedAt - a.e.finishedAt;
      if (fa !== fb) return fa ? -1 : 1;
      return a.i - b.i;
    })
    .map(({ e }) => ({ ...e, archived: e.archived === true }));
}

/** Writes a live record and reports whether it was stored. Never throws. */
export function saveRecord(storage, key, session) {
  try {
    writeRecord(storage, key, session);
    return true;
  } catch {
    return false;
  }
}

/** Reads the last open track and level when both are still offered. Never throws. */
export function readLastActive(storage, { tracks = [], levels = [] } = {}) {
  try {
    const value = JSON.parse(storage.getItem(LAST_ACTIVE_KEY) ?? "null");
    if (value && typeof value === "object"
      && typeof value.track === "string" && typeof value.level === "string"
      && tracks.includes(value.track) && levels.includes(value.level)) {
      return { track: value.track, level: value.level };
    }
    return null;
  } catch {
    return null;
  }
}

/** Remembers the last open track and level. Returns false when it cannot be stored. */
export function writeLastActive(storage, track, level) {
  try {
    storage.setItem(LAST_ACTIVE_KEY, JSON.stringify({ track, level }));
    return true;
  } catch {
    return false;
  }
}
