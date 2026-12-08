import { criteriaFor } from "./prep.mjs";
import { QUESTION_MINUTES, SESSION_MINUTES } from "./session.mjs";

export function wordCount(text = "") {
  const trimmed = String(text ?? "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Pure: returns the new spent time, never mutating the question. */
export function addTime(question, ms) {
  const add = Math.min(Math.max(0, Number(ms) || 0), SESSION_MINUTES * 60_000);
  return (Number(question?.spentMs) || 0) + add;
}

const round2 = value => Math.round(value * 100) / 100;
const validScore = value => value === 0 || value === 1 || value === 2;

/** Never throws on legacy or partial sessions. */
export function summarize(session) {
  const qs = Array.isArray(session?.questions) ? session.questions : [];
  const items = qs.map((q, i) => {
    const allowance = q?.minutes ?? QUESTION_MINUTES;
    const spentMs = Number(q?.spentMs) || 0;
    return {
      index: i,
      number: String(i + 1).padStart(2, "0"),
      title: q?.title ?? "",
      kind: q?.kind ?? "Practical",
      confidence: q?.selfReview?.confidence ?? "",
      notesWords: wordCount(q?.notes),
      reviewed: Boolean(q?.reviewed),
      revealedBeforeNotes: q?.revealedBeforeNotes === true,
      allowance,
      spentMin: Math.round(spentMs / 60_000),
      overTime: spentMs > allowance * 60_000,
    };
  });

  const stats = new Map();
  let scoreSum = 0;
  let scoreCount = 0;
  qs.forEach(q => {
    const scores = q?.selfReview?.scores;
    if (!scores || typeof scores !== "object") return;
    for (const c of criteriaFor(session?.track, q?.kind)) {
      if (!Object.hasOwn(scores, c.id) || !validScore(scores[c.id])) continue;
      const s = stats.get(c.id) ?? { sum: 0, count: 0 };
      s.sum += scores[c.id];
      s.count += 1;
      stats.set(c.id, s);
      scoreSum += scores[c.id];
      scoreCount += 1;
    }
  });

  const criteria = [
    ...criteriaFor(session?.track, "Discussion").map(c => ({ ...c, group: "discussion" })),
    ...criteriaFor(session?.track, "Practical").map(c => ({ ...c, group: "practical" })),
  ].map(c => {
    const s = stats.get(c.id);
    return { id: c.id, label: c.label, group: c.group,
      scored: s?.count ?? 0, average: s ? round2(s.sum / s.count) : null };
  });

  const weakest = criteria
    .filter(c => c.average !== null && c.average < 1.5)
    .sort((a, b) => a.average - b.average)
    .slice(0, 3);
  const averageScore = scoreCount ? round2(scoreSum / scoreCount) : null;

  const stuck = items.filter(i => i.confidence === "stuck");
  const peeked = items.filter(i => i.revealedBeforeNotes);
  const overTime = items.filter(i => i.overTime);
  const empty = items.filter(i => i.notesWords === 0);

  const focus = [
    ...weakest.map(c => `Practice “${c.label}”: you scored it ${c.average.toFixed(1)} of 2.`),
    ...stuck.map(i => `Revisit “${i.title}”: you marked it stuck.`),
    ...peeked.map(i => `Retry “${i.title}” without looking at the model answer.`),
    ...overTime.map(i => `Work on pacing for “${i.title}” (${i.spentMin} of ${i.allowance} min).`),
    ...empty.map(i => `Draft an answer for “${i.title}”.`),
  ].slice(0, 4);
  if (focus.length === 0) {
    focus.push("Repeat this level with the other case group, or try the next level up.");
  }

  const { startedAt, finishedAt } = session ?? {};
  const minutesPracticed = finishedAt && startedAt
    ? Math.min(SESSION_MINUTES, Math.max(1, Math.round((finishedAt - startedAt) / 60_000)))
    : null;

  return {
    total: items.length,
    reviewed: items.filter(i => i.reviewed).length,
    withNotes: items.filter(i => i.notesWords > 0).length,
    items,
    stuck,
    unreviewed: items.filter(i => !i.reviewed),
    empty,
    peeked,
    overTime,
    criteria,
    weakest,
    averageScore,
    focus,
    minutesPracticed,
  };
}

export function toMarkdown(session, summary, trackName = session?.track) {
  const stamp = typeof session?.finishedAt === "number" ? session.finishedAt
    : typeof session?.startedAt === "number" ? session.startedAt : null;
  const date = stamp === null || Number.isNaN(new Date(stamp).getTime())
    ? "" : ` · ${new Date(stamp).toISOString().slice(0, 10)}`;
  const attempt = (Number(session?.attempt) || 0) + 1;
  const scored = summary.criteria.filter(c => c.average !== null);
  const lines = [
    "# Interview practice debrief",
    "",
    `${trackName ?? ""} · ${session?.level ?? ""} · session ${attempt}${date}`,
    `Reviewed ${summary.reviewed}/${summary.total} · notes on ${summary.withNotes}/${summary.total} · average self-score ${
      summary.averageScore === null ? "not scored" : summary.averageScore.toFixed(1) + "/2"}`,
    "",
    "## Work on next",
    ...summary.focus.map(line => `- ${line}`),
    "",
    "## Scores by criterion",
    ...(scored.length
      ? scored.map(c => `- ${c.label}: ${c.average.toFixed(1)}/2 (${c.scored})`)
      : ["- Not scored"]),
    "",
    "## Prompts",
  ];
  const qs = Array.isArray(session?.questions) ? session.questions : [];
  summary.items.forEach(item => {
    const q = qs[item.index];
    lines.push(
      "",
      `### ${item.number} ${item.title}`,
      `${item.kind} · ${item.spentMin} of ${item.allowance} min · confidence: ${item.confidence || "not set"}`,
    );
    const notes = String(q?.notes ?? "").trim();
    if (notes) lines.push("Notes:", notes);
    const well = String(q?.selfReview?.strengths ?? "").trim();
    if (well) lines.push(`Went well: ${well}`);
    const improve = String(q?.selfReview?.improve ?? "").trim();
    if (improve) lines.push(`Improve: ${improve}`);
  });
  return lines.join("\n");
}

export function historyEntry(session, summary) {
  return {
    id: session.id,
    track: session.track,
    level: session.level,
    attempt: session.attempt,
    finishedAt: session.finishedAt,
    expired: Boolean(session.expired),
    total: summary.total,
    reviewed: summary.reviewed,
    withNotes: summary.withNotes,
    averageScore: summary.averageScore,
    weakest: summary.weakest.map(c => c.label),
  };
}

export function readiness(history, track, level) {
  const list = (Array.isArray(history) ? history : [])
    .filter(e => e && e.track === track && e.level === level)
    .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));
  const last3 = list.slice(-3);
  const counts = new Map();
  for (const entry of last3) {
    for (const label of new Set(Array.isArray(entry.weakest) ? entry.weakest : [])) {
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  return {
    sessions: list.length,
    lastFinishedAt: list.length ? list[list.length - 1].finishedAt ?? null : null,
    averages: last3.map(e => e.averageScore).filter(v => typeof v === "number"),
    recurringWeak: [...counts].filter(([, n]) => n >= 2).map(([label]) => label),
  };
}
