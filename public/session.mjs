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
  const discussion = rounds.flatMap(([title, opening, followUp, rubric]) => [
    { title, prompt: opening, rubric, kind: "Discussion", minutes: 5 },
    { title: title + " follow-up", prompt: followUp + " " + followUpDepth[level], rubric, kind: "Follow-up", minutes: 5 },
  ]);
  const practical = ordered.slice(0, 4).map(item => ({ ...item, kind: "Practical", minutes: 20 }));
  const durationMs = SESSION_MINUTES * 60_000;
  return {
    id: `${track}-${level.toLowerCase().replace(/\W+/g, "-")}-${now}-${safeAttempt}`,
    track,
    level,
    attempt: safeAttempt,
    startedAt: now,
    durationMs,
    deadlineAt: now + durationMs,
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

export function remainingMs(session, now = Date.now()) {
  return Math.max(0, session.deadlineAt - now);
}

export const APP_TITLE = "Amazing Interview Prep — Practice Studio";
export const WARNING_MINUTES = [10, 5, 1];

/** The smallest warning threshold (in minutes) that the time left has reached, or null. */
export function warningThreshold(ms) {
  if (!(ms > 0)) return null;
  return [...WARNING_MINUTES].sort((a, b) => a - b).find(t => ms <= t * 60_000) ?? null;
}

export function warningText(threshold) {
  return {
    10: "Less than 10 minutes left. Start wrapping up your current answer.",
    5: "Less than 5 minutes left.",
    1: "Less than 1 minute left. Finish your current thought.",
  }[threshold] ?? "";
}

/** Whole minutes, rounded up: "2h", "1h 12m", "12m". */
export function formatDuration(ms) {
  const total = Math.max(0, Math.ceil(ms / 60_000));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours && minutes) return `${hours}h ${minutes}m`;
  if (hours) return `${hours}h`;
  return `${minutes}m`;
}

export function documentTitle(view, ms = 0) {
  if (view === "session") return `${formatDuration(ms)} left · Amazing Interview Prep`;
  if (view === "time-up") return "Time is up · Amazing Interview Prep";
  if (view === "finish") return "Session complete · Amazing Interview Prep";
  return APP_TITLE;
}

/** Unfinished sessions that still have time left, newest first. */
export function resumableSessions(entries, now = Date.now()) {
  return entries
    .filter(({ session }) => session?.status === "in-progress" && remainingMs(session, now) > 0)
    .sort((a, b) => (b.session.startedAt ?? 0) - (a.session.startedAt ?? 0));
}

const CONFIDENCE_LABELS = {
  strong: "I felt strong and clear",
  mixed: "I had a good start, with gaps",
  stuck: "I got stuck or lost structure",
};

export function notesMarkdown(session, { trackName = session.track } = {}) {
  const started = new Date(session.startedAt).toISOString().slice(0, 16).replace("T", " ");
  const status = session.status === "complete"
    ? (session.expired ? "Ended when time ran out" : "Complete")
    : "In progress";
  const blocks = [
    `# Interview notes: ${trackName}, ${session.level}`,
    `- Session: ${String(session.attempt + 1).padStart(2, "0")}\n- Started: ${started} UTC\n- Status: ${status}`,
  ];
  (session.questions ?? []).forEach((question, index) => {
    const review = question.selfReview ?? {};
    blocks.push(
      `## ${index + 1}. ${question.title}`,
      `Type: ${question.kind ?? "Practical"}`,
      `${question.prompt}`,
      "### Your notes",
      (question.notes ?? "").trim() || "_No notes._",
      "### Self-review",
      `- How it felt: ${CONFIDENCE_LABELS[review.confidence] ?? "Not recorded"}\n` +
        `- What went well: ${(review.strengths ?? "").trim() || "Not recorded"}\n` +
        `- What to improve: ${(review.improve ?? "").trim() || "Not recorded"}\n` +
        `- Reviewed: ${question.reviewed ? "yes" : "no"}`,
    );
  });
  return blocks.join("\n\n") + "\n";
}

export function notesFileName(session) {
  const date = new Date(session.startedAt).toISOString().slice(0, 10);
  return `interview-notes-${session.track}-${session.level.toLowerCase().replace(/\W+/g, "-")}-${date}.md`;
}
