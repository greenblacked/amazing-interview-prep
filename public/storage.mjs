// Each track and level owns one record. Legacy sessions migrate on their next save.
export const HISTORY_KEY = "interview:history";
// Most recent entries kept per track and level.
export const HISTORY_LIMIT = 30;

function validSession(session) {
  if (!session || typeof session !== "object" || !Array.isArray(session.questions)) return false;
  if (session.questions.length === 0) return false;
  if (!session.questions.every(q => q && typeof q === "object")) return false;
  return Number.isFinite(session.deadlineAt);
}

function normalize(record) {
  const session = record?.session;
  const valid = validSession(session);
  if (valid && !(Number.isInteger(session.currentIndex)
    && session.currentIndex >= 0 && session.currentIndex < session.questions.length)) {
    session.currentIndex = 0;
  }
  return {
    session: valid ? session : undefined,
    nextAttempt: Number.isInteger(record?.nextAttempt) && record.nextAttempt >= 0
      ? record.nextAttempt : 0,
  };
}

export function readRecord(storage, key) {
  const saved = storage.getItem("interview:session:" + key);
  if (saved) return normalize(JSON.parse(saved));
  const legacy = JSON.parse(storage.getItem("amazing-interview-prep:v1") || "{}");
  return normalize({ session: legacy?.sessions?.[key], nextAttempt: legacy?.attempts?.[key] ?? 0 });
}

export function writeRecord(storage, key, session) {
  storage.setItem("interview:session:" + key, JSON.stringify({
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

export function appendHistory(storage, entry) {
  const list = readHistory(storage)
    .filter(e => typeof entry.id !== "string" || e.id !== entry.id);
  list.push(entry);
  const counts = new Map();
  const kept = [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const key = `${list[i].track}:${list[i].level}`;
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    if (n <= HISTORY_LIMIT) kept.push(list[i]);
  }
  const capped = kept.reverse();
  storage.setItem(HISTORY_KEY, JSON.stringify(capped));
  return capped;
}

export function persistRecord(storage, key, session) {
  try {
    writeRecord(storage, key, session);
    return true;
  } catch {
    return false;
  }
}
