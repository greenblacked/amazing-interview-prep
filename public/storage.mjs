// Each track and level owns one record. Legacy sessions migrate on their next save.
export const HISTORY_KEY = "interview:history";
export const HISTORY_LIMIT = 30;

function normalize(record) {
  const session = record?.session;
  return {
    session: session && typeof session === "object" && Array.isArray(session.questions)
      ? session : undefined,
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
  const capped = list.slice(-HISTORY_LIMIT);
  storage.setItem(HISTORY_KEY, JSON.stringify(capped));
  return capped;
}
