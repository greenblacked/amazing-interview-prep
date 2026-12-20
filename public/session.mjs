import { discussionRounds } from "./bank.mjs";
export const SESSION_MINUTES = 120;
export const QUESTION_MINUTES = 20; // Also used by previously saved sessions.

function hashSeed(value) {
  let h = 2166136261;
  for (const char of String(value)) {
    h ^= char.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(items, seed) {
  const result = [...items];
  const random = randomFor(seed);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Build a complete two-hour interview session. Each attempt uses one of two
 * complementary case groups, so adjacent attempts never repeat a case.
 */
export function createSession({
  track,
  level,
  cases,
  attempt = 0,
  now = Date.now(),
  timed = true,
}) {
  if (!track || !level || !Array.isArray(cases) || cases.length === 0) {
    throw new TypeError("track, level, and at least one case are required");
  }
  const safeAttempt = Math.max(0, Math.floor(Number(attempt) || 0));
  const groupSize = Math.ceil(cases.length / 2);
  const groupStart = (safeAttempt % 2) * groupSize;
  const group = cases.slice(
    groupStart,
    safeAttempt % 2 === 0 ? groupSize : cases.length,
  );
  const ordered = shuffled(group, hashSeed(`${track}/${level}/${safeAttempt}`));
  const oralPool = discussionRounds(track);
  const deck = shuffled(oralPool, hashSeed(`oral/${track}/${level}`));
  const offset = (safeAttempt * 4) % deck.length;
  const rounds = shuffled(deck.slice(offset, offset + 4), hashSeed(`order/${safeAttempt}`));
  const followUpDepth = {
    Junior: "Walk through one concrete example.",
    "Mid-level": "Compare two plausible answers and explain your choice.",
    Senior: "Identify the assumption that matters most and what evidence would change your decision.",
  };
  const discussion = rounds.flatMap(round => {
    const r = Array.isArray(round)
      ? { title: round[0], opening: round[1], followUp: round[2], rubric: round[3] }
      : round;
    const { title, opening, followUp, rubric } = r;
    const ids = typeof r.id === "string"
      ? [{ id: r.id, roundId: r.id }, { id: r.id + "-follow-up", roundId: r.id }]
      : [{}, {}];
    return [
      { ...ids[0], title, prompt: opening, rubric, kind: "Discussion", minutes: 5 },
      { ...ids[1], title: title + " follow-up", prompt: followUp + " " + followUpDepth[level], rubric, kind: "Follow-up", minutes: 5 },
    ];
  });
  const practical = ordered.slice(0, 4).map(item => ({ ...item, kind: "Practical", minutes: 20 }));
  const durationMs = SESSION_MINUTES * 60_000;
  const isTimedSession = timed !== false;
  return {
    id: `${track}-${level.toLowerCase().replace(/\W+/g, "-")}-${now}-${safeAttempt}`,
    track,
    level,
    attempt: safeAttempt,
    startedAt: now,
    durationMs,
    timed: isTimedSession,
    deadlineAt: isTimedSession ? now + durationMs : null,
    pausedAt: null,
    pausedRemainingMs: null,
    pausedTotalMs: 0,
    status: "in-progress",
    currentIndex: 0,
    questions: [...discussion, ...practical].map((item, index) => ({
      ...item,
      id: item.id ?? `${track}-${level}-${index}`,
      notes: "",
      selfReview: { confidence: "", strengths: "", improve: "" },
      reviewed: false,
    })),
  };
}

/** An absent flag means timed, so sessions saved before untimed mode stay timed. */
export function isTimed(session) {
  return session?.timed !== false;
}

/** True while a timed session has its clock stopped. */
export function isPaused(session) {
  return isTimed(session)
    && Number.isFinite(session?.pausedAt)
    && Number.isFinite(session?.pausedRemainingMs);
}

export function remainingMs(session, now = Date.now()) {
  if (!isTimed(session)) return Infinity;
  if (isPaused(session)) return Math.max(0, session.pausedRemainingMs);
  return Math.max(0, session.deadlineAt - now);
}

/** Pure: freezes the clock. Returns the same object when there is nothing to pause. */
export function pauseClock(session, now = Date.now()) {
  if (!isTimed(session) || isPaused(session) || session?.status !== "in-progress") return session;
  const left = remainingMs(session, now);
  if (!(left > 0)) return session;
  return { ...session, pausedAt: now, pausedRemainingMs: left };
}

/** Pure: restarts the clock from the frozen time left. Returns the same object when not paused. */
export function resumeClock(session, now = Date.now()) {
  if (!isPaused(session)) return session;
  const total = Number(session.pausedTotalMs);
  return {
    ...session,
    deadlineAt: now + session.pausedRemainingMs,
    pausedAt: null,
    pausedRemainingMs: null,
    pausedTotalMs: (Number.isFinite(total) && total > 0 ? total : 0)
      + Math.max(0, now - session.pausedAt),
  };
}

const plannedMinutes = q => (q?.minutes > 0 ? q.minutes : QUESTION_MINUTES);

/** Index of the question whose planned window contains the elapsed time. */
export function plannedIndexAt(session, elapsedMs) {
  const qs = Array.isArray(session?.questions) ? session.questions : [];
  if (qs.length === 0 || !(elapsedMs > 0)) return 0;
  let end = 0;
  for (let i = 0; i < qs.length; i += 1) {
    end += plannedMinutes(qs[i]) * 60_000;
    if (elapsedMs < end) return i;
  }
  return qs.length - 1;
}

/** Where the plan says you should be, and how many prompts behind that is. */
export function planStatus(session, now = Date.now()) {
  const qs = Array.isArray(session?.questions) ? session.questions : [];
  if (!isTimed(session) || qs.length === 0 || session?.status !== "in-progress") return null;
  const duration = Number.isFinite(session.durationMs) ? session.durationMs : SESSION_MINUTES * 60_000;
  const elapsed = Math.min(duration, Math.max(0, duration - remainingMs(session, now)));
  const plannedIndex = plannedIndexAt(session, elapsed);
  const current = Number.isInteger(session.currentIndex) ? session.currentIndex : 0;
  return { plannedIndex, behind: plannedIndex - current };
}

/** Prompt time saved so far plus the open stretch, for a session with no clock. */
export function practicedMs(session, now, enteredAt) {
  const qs = Array.isArray(session?.questions) ? session.questions : [];
  const saved = qs.reduce((sum, q) => (Number(q?.spentMs) > 0 ? sum + Number(q.spentMs) : sum), 0);
  return saved + (Number.isFinite(enteredAt) ? Math.max(0, now - enteredAt) : 0);
}

/** Pure: returns a new selfReview with one criterion score set, or cleared for null/undefined. */
export function withScore(selfReview, id, value) {
  const current = selfReview?.scores;
  const scores = current && typeof current === "object" && !Array.isArray(current) ? { ...current } : {};
  if (value === 0 || value === 1 || value === 2) scores[id] = value;
  else delete scores[id];
  return { confidence: "", strengths: "", improve: "", ...selfReview, scores };
}

/** Pure: replaces the reflection fields and keeps the scores. */
export function withReflection(selfReview, { confidence, strengths, improve }) {
  return { ...selfReview, confidence, strengths, improve };
}

export function revealOutcome(notes, now) {
  return { revealedAt: now, revealedBeforeNotes: !String(notes ?? "").trim() };
}

export function finishedAtFor(session, expired, now = Date.now()) {
  return expired && Number.isFinite(session?.deadlineAt) ? Math.min(now, session.deadlineAt) : now;
}

export function isExpiredInProgress(session, now = Date.now()) {
  return session?.status === "in-progress"
    && isTimed(session)
    && !isPaused(session)
    && Number.isFinite(session?.deadlineAt)
    && remainingMs(session, now) <= 0;
}

export function liveSpentMs(spentMs, enteredAt, now) {
  return (Number(spentMs) > 0 ? Number(spentMs) : 0)
    + (enteredAt === null || enteredAt === undefined ? 0 : Math.max(0, now - enteredAt));
}

/** The title of the page outside a session; matches the title in index.html. */
export const APP_TITLE = "Amazing Interview Prep · Practice Studio";
/** Minutes left at which the time warnings fire, largest first. */
export const WARNING_MINUTES = Object.freeze([30, 10, 5, 1]);
const SUFFIX = " · Amazing Interview Prep";

/** The smallest warning threshold (in minutes) that still covers the time left, or null. */
export function warningThreshold(ms) {
  if (!(Number.isFinite(ms) && ms > 0)) return null;
  const sorted = [...WARNING_MINUTES].sort((a, b) => a - b);
  return sorted.find(t => ms <= t * 60_000) ?? null;
}

/** The sentence announced for a warning threshold, or an empty string. */
export function warningText(threshold) {
  const texts = {
    30: "Less than 30 minutes left.",
    10: "Less than 10 minutes left. Start wrapping up your current answer.",
    5: "Less than 5 minutes left.",
    1: "Less than 1 minute left. Finish your current thought.",
  };
  return texts[threshold] ?? "";
}

function minutesLabel(ms) {
  const m = Number.isFinite(ms) && ms > 0 ? Math.ceil(ms / 60_000) : 0;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 === 0 ? `${h} h` : `${h} h ${m % 60} min`;
}

/** The document title for the current view, so the time left shows in the tab. */
export function documentTitle(view, { ms = 0, paused = false, timed = true } = {}) {
  if (view === "session") {
    const base = timed ? `${minutesLabel(ms)} left${SUFFIX}` : `Untimed session${SUFFIX}`;
    return paused && timed ? `Paused · ${base}` : base;
  }
  if (view === "time-up") return `Time is up${SUFFIX}`;
  if (view === "finish") return `Session complete${SUFFIX}`;
  return APP_TITLE;
}

/** Short hint shown beside the leave button about what happens to the clock. */
export function leaveHint(session, now = Date.now()) {
  if (!isTimed(session)) return "Practice time stops";
  if (isPaused(session)) return "Clock paused";
  if (isExpiredInProgress(session, now)) return "Time is up";
  return "Clock keeps running";
}

function slug(value) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "session";
}

/** The file name for downloaded notes. */
export function notesFileName(session) {
  const date = Number.isFinite(session?.startedAt)
    ? new Date(session.startedAt).toISOString().slice(0, 10) : "undated";
  return `interview-notes-${slug(session?.track)}-${slug(session?.level)}-${date}.md`;
}
