// Each track and level owns one record. Legacy sessions migrate on their next save.
// Every helper after writeRecord tolerates a missing or failing storage (private mode, blocked cookies).
export const RECORD_PREFIX = "interview:session:";
export const LAST_ACTIVE_KEY = "interview:last";
const LEGACY_KEY = "amazing-interview-prep:v1";

export function readRecord(storage, key) {
  const saved = storage.getItem(RECORD_PREFIX + key);
  if (saved) return JSON.parse(saved);
  const legacy = JSON.parse(storage.getItem(LEGACY_KEY) || "{}");
  return { session: legacy.sessions?.[key], nextAttempt: legacy.attempts?.[key] ?? 0 };
}

export function writeRecord(storage, key, session) {
  storage.setItem(RECORD_PREFIX + key, JSON.stringify({
    session, nextAttempt: session.attempt + 1,
  }));
}

/** Write a record without throwing; returns whether it was saved. */
export function saveRecord(storage, key, session) {
  try {
    writeRecord(storage, key, session);
    return true;
  } catch {
    return false;
  }
}

/** The track and level last opened, or null when missing, corrupt or no longer offered. */
export function readLastActive(storage, { tracks = [], levels = [] } = {}) {
  try {
    const value = JSON.parse(storage.getItem(LAST_ACTIVE_KEY) ?? "null");
    return value && tracks.includes(value.track) && levels.includes(value.level)
      ? { track: value.track, level: value.level }
      : null;
  } catch {
    return null;
  }
}

export function writeLastActive(storage, track, level) {
  try {
    storage.setItem(LAST_ACTIVE_KEY, JSON.stringify({ track, level }));
    return true;
  } catch {
    return false;
  }
}

/** Every saved session once, as { key: "<track>:<level>", session }; current records win over legacy ones. */
export function listSessions(storage) {
  try {
    const keys = [];
    for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i));
    const found = new Map();
    for (const name of keys) {
      if (typeof name !== "string" || !name.startsWith(RECORD_PREFIX)) continue;
      try {
        const record = JSON.parse(storage.getItem(name));
        if (record?.session && typeof record.session === "object") {
          found.set(name.slice(RECORD_PREFIX.length), record.session);
        }
      } catch { /* skip corrupt record */ }
    }
    try {
      const legacy = JSON.parse(storage.getItem(LEGACY_KEY) || "{}");
      for (const [key, session] of Object.entries(legacy.sessions ?? {})) {
        if (!found.has(key) && session && typeof session === "object") found.set(key, session);
      }
    } catch { /* ignore corrupt legacy data */ }
    return [...found].map(([key, session]) => ({ key, session }));
  } catch {
    return [];
  }
}
