import { tracks, levels, questions, practiceAnswer } from "./bank.mjs";
import {
  createSession,
  remainingMs,
  SESSION_MINUTES,
  QUESTION_MINUTES,
  withScore,
  withReflection,
  revealOutcome,
  finishedAtFor,
  isExpiredInProgress,
  liveSpentMs,
} from "./session.mjs";

import { readRecord, writeRecord, readHistory, appendHistory } from "./storage.mjs";
import { briefFor, criteriaFor, SCORE_LABELS, trackTag, paceFor, PACE_LABELS, formatDuration, shapeFor } from "./prep.mjs";
import { summarize, toMarkdown, historyEntry, readiness, addTime, wordCount, spentMinutes, isOverTime } from "./debrief.mjs";

const $ = (selector) => document.querySelector(selector);
const welcomeView = $("#welcome-view");
const sessionView = $("#session-view");
const finishView = $("#finish-view");
let releaseEditor;
const reducedMotion = typeof matchMedia === "function"
  ? matchMedia("(prefers-reduced-motion: reduce)")
  : { matches: true };
const memoryRecords = new Map();
let activeTrack = tracks[0]?.slug;
let activeLevel = levels[1] ?? levels[0];
let session = null;
let timerHandle = null;
let enteredAt = null;
let lastMilestone = Infinity;
const MILESTONES = [30, 10, 1];

function milestoneFor(ms) {
  const hit = MILESTONES.filter(value => ms <= value * 60_000);
  return hit.length ? Math.min(...hit) : Infinity;
}

function loadRecord(key) {
  if (memoryRecords.has(key)) return memoryRecords.get(key);
  try { return readRecord(localStorage, key); }
  catch { return { nextAttempt: 0 }; }
}

function setSaveState(text) {
  const el = $("#save-state");
  if (el.textContent !== text) el.textContent = text;
}

function persist() {
  const key = recordKey(session.track, session.level);
  try {
    if (!navigator.locks) throw new Error("Persistent editing unavailable");
    writeRecord(localStorage, key, session);
    memoryRecords.delete(key);
    setSaveState("Saved on this device");
  } catch {
    memoryRecords.set(key, { session, nextAttempt: session.attempt + 1 });
    setSaveState("Only in this tab · copy notes before closing");
  }
}

async function editSession(resume = false) {
  const key = recordKey();
  const enter = async () => {
    const record = loadRecord(key);
    if (resume) {
      if (record.session?.status !== "in-progress") {
        renderResumeCallout();
        $("#start-button").focus();
        return;
      }
      openSession(record.session);
    } else await startNewSession(record);
  };
  if (!navigator.locks) return enter();
  await navigator.locks.request("interview:editor:" + key, { ifAvailable: true }, async lock => {
    if (!lock) {
      $("#editor-message").textContent = "This session is open in another tab. Return to its overview to edit here.";
      return;
    }
    if (key !== recordKey() || welcomeView.hidden) return;
    $("#editor-message").textContent = "";
    const closed = new Promise(resolve => { releaseEditor = resolve; });
    try {
      await enter();
      if (!sessionView.hidden) await closed;
    } finally {
      releaseEditor = null;
    }
  });
}

function recordKey(track = activeTrack, level = activeLevel) {
  return `${track}:${level}`;
}
function currentRecord() {
  return loadRecord(recordKey()).session ?? null;
}
function activeTrackObject() {
  return tracks.find((item) => item.slug === activeTrack) ?? tracks[0];
}

function renderSelectors() {
  const trackGrid = $("#track-grid");
  trackGrid.replaceChildren();
  tracks.forEach((track, index) => {
    const button = document.createElement("button");
    button.className = "track-option";
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(track.slug === activeTrack));
    button.tabIndex = track.slug === activeTrack ? 0 : -1;
    button.dataset.slug = track.slug;
    const title = document.createElement("strong");
    title.textContent = track.name;
    const small = document.createElement("small");
    small.textContent = trackTag(track.slug);
    const glyph = document.createElement("span");
    glyph.className = "track-glyph";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = String(index + 1).padStart(2, "0");
    button.append(title, small, glyph);
    button.addEventListener("click", () => {
      activeTrack = track.slug;
      renderSelectors();
      $('#track-grid [aria-checked="true"]').focus();
    });
    button.addEventListener(
      "keydown",
      radioKeyHandler(".track-option", button),
    );
    trackGrid.append(button);
  });
  const levelPicker = $("#level-picker");
  levelPicker.replaceChildren();
  levels.forEach((level) => {
    const button = document.createElement("button");
    button.className = "level-option";
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(level === activeLevel));
    button.tabIndex = level === activeLevel ? 0 : -1;
    button.textContent = level;
    button.addEventListener("click", () => {
      activeLevel = level;
      renderSelectors();
      $('#level-picker [aria-checked="true"]').focus();
    });
    button.addEventListener(
      "keydown",
      radioKeyHandler(".level-option", button),
    );
    levelPicker.append(button);
  });
  $("#track-description").textContent = activeTrackObject()?.description ?? "";
  renderBrief();
  renderResumeCallout();
}

function fillList(selector, items) {
  const list = $(selector);
  list.replaceChildren();
  for (const text of items) {
    const li = document.createElement("li");
    li.textContent = text;
    list.append(li);
  }
}

function renderBrief() {
  let brief;
  try { brief = briefFor(activeTrack, activeLevel); } catch { return; }
  $("#brief-title").textContent = `Before your ${activeTrackObject().name} interview`;
  $("#brief-focus").textContent = brief.focus;
  $("#brief-bar").textContent = `${activeLevel} bar: ${brief.bar}`;
  fillList("#brief-assess", brief.assess);
  fillList("#brief-structure", brief.structure);
  fillList("#brief-pitfalls", brief.pitfalls);
  let history = [];
  try { history = readHistory(localStorage); } catch {}
  const r = readiness(history, activeTrack, activeLevel);
  const line = $("#brief-history");
  if (r.sessions === 0) {
    line.hidden = true;
    return;
  }
  let text = `${r.sessions} finished ${r.sessions === 1 ? "session" : "sessions"} at this level.`;
  if (r.averages.length) text += ` Recent self-scores: ${r.averages.map(a => a.toFixed(1)).join(", ")} of 2.`;
  if (r.recurringWeak.length) text += ` Recurring weak spot: ${r.recurringWeak.join(", ")}.`;
  line.textContent = text;
  line.hidden = false;
}

function radioKeyHandler(selector, button) {
  return (event) => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    const list = [...button.parentElement.querySelectorAll(selector)];
    const delta = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1;
    const next =
      list[(list.indexOf(button) + delta + list.length) % list.length];
    next.click();
  };
}

function renderResumeCallout() {
  $("#editor-message").textContent = "";
  const callout = $("#resume-callout");
  const list = [];
  for (const t of tracks) for (const lvl of levels) {
    const saved = loadRecord(recordKey(t.slug, lvl)).session;
    if (saved?.status === "in-progress") list.push({ t, lvl, s: saved });
  }
  if (list.length === 0) {
    callout.hidden = true;
    return;
  }
  callout.hidden = false;
  callout.replaceChildren();
  const title = document.createElement("p");
  title.className = "resume-title";
  title.textContent = list.length === 1 ? "Unfinished session" : "Unfinished sessions";
  const ul = document.createElement("ul");
  ul.className = "unfinished-list";
  for (const { t, lvl, s: saved } of list) {
    const li = document.createElement("li");
    li.className = "unfinished-item";
    const label = document.createElement("span");
    const expired = isExpiredInProgress(saved);
    label.textContent = expired
      ? `${t.name} · ${lvl} · time is up`
      : `${t.name} · ${lvl} · ${formatDuration(remainingMs(saved))} left`;
    const resume = document.createElement("button");
    resume.type = "button";
    resume.className = "button button-quiet";
    resume.textContent = expired ? "View debrief" : "Resume";
    resume.setAttribute("aria-label", expired ? `View debrief for ${t.name} ${lvl} session` : `Resume ${t.name} ${lvl} session`);
    resume.dataset.key = recordKey(t.slug, lvl);
    resume.addEventListener("click", () => {
      activeTrack = t.slug;
      activeLevel = lvl;
      renderSelectors();
      $(`#resume-callout [data-key="${recordKey(t.slug, lvl)}"]`)?.focus();
      editSession(true);
    });
    li.append(label, resume);
    ul.append(li);
  }
  callout.append(title, ul);
}

function showView(view) {
  if (view !== "session") releaseEditor?.();
  welcomeView.hidden = view !== "welcome";
  sessionView.hidden = view !== "session";
  finishView.hidden = view !== "finish";
  const section = document.getElementById(view + "-view");
  if (view !== "session") section.querySelector("h1").focus({ preventScroll: true });
  window.scrollTo(0, 0);
  animateEntrance(section);
}

function animateEntrance(element) {
  if (typeof element.getAnimations === "function") element.getAnimations().forEach(animation => animation.cancel());
  if (reducedMotion.matches || typeof element.animate !== "function") return;
  element.animate(
    [{ opacity: 0.78, transform: "translateY(5px)" }, { opacity: 1, transform: "translateY(0)" }],
    { duration: 190, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}

function openDialog(dialog) {
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function closeDialog(dialog) {
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}

let settleConfirm = null;

function confirmAction({ title, text, accept = "Confirm", cancel = "Keep going" }) {
  const dialog = $("#confirm-dialog");
  if (typeof dialog.showModal !== "function") {
    return Promise.resolve(window.confirm(`${title}\n\n${text}`));
  }
  $("#confirm-title").textContent = title;
  $("#confirm-text").textContent = text;
  $("#confirm-accept").textContent = accept;
  $("#confirm-cancel").textContent = cancel;
  return new Promise(resolve => {
    const onAccept = () => done(true);
    const onCancel = () => done(false);
    const onBackdrop = event => { if (event.target === dialog) done(false); };
    function done(value) {
      settleConfirm = null;
      $("#confirm-accept").removeEventListener("click", onAccept);
      $("#confirm-cancel").removeEventListener("click", onCancel);
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("click", onBackdrop);
      if (dialog.open) dialog.close();
      resolve(value);
    }
    settleConfirm = done;
    $("#confirm-accept").addEventListener("click", onAccept);
    $("#confirm-cancel").addEventListener("click", onCancel);
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("click", onBackdrop);
    dialog.showModal();
    $("#confirm-cancel").focus();
  });
}

async function startNewSession(record) {
  const unfinished = record.session;
  if (isExpiredInProgress(unfinished)) {
    openSession(unfinished);
    return;
  }
  if (unfinished?.status === "in-progress" && !isExpiredInProgress(unfinished)) {
    const confirmed = await confirmAction({
      title: "Replace your unfinished session?",
      text: "Its notes, scores and self-review will be lost.",
      accept: "Replace it",
    });
    if (!confirmed) return;
  }
  const attempt = record.nextAttempt ?? 0;
  const cases = questions(activeTrack, activeLevel);
  session = createSession({
    track: activeTrack,
    level: activeLevel,
    cases,
    attempt,
    now: Date.now(),
  });
  openSession(session);
}

function openSession(record) {
  session = record;
  activeTrack = session.track;
  activeLevel = session.level;
  if (remainingMs(session) <= 0) {
    completeSession(true);
    return;
  }
  $("#session-track-label").textContent =
    tracks.find((t) => t.slug === session.track)?.name ?? session.track;
  $("#session-level-label").textContent = session.level;
  $("#attempt-number").textContent = String(session.attempt + 1).padStart(
    2,
    "0",
  );
  showView("session");
  persist();
  renderQuestion();
  $("#question-title").focus({ preventScroll: true });
  enteredAt = Date.now();
  lastMilestone = milestoneFor(remainingMs(session));
  updateTimer();
  clearInterval(timerHandle);
  timerHandle = setInterval(updateTimer, 1000);
}

function activeQuestion() {
  return session?.questions[session.currentIndex];
}

function renderQuestion() {
  const question = activeQuestion();
  if (!question) return;
  const index = session.currentIndex;
  const total = session.questions.length;
  $("#question-number").textContent =
    `QUESTION ${String(index + 1).padStart(2, "0")}`;
  $("#question-title").textContent = question.title;
  $("#question-prompt").textContent = question.prompt;
  const strategy = session.track === "engineering-management" && question.title === "Strategy";
  const strategyFollowUp = session.track === "engineering-management" && question.title === "Strategy follow-up";
  $("#strategy-examples").hidden = !strategy;
  const strategyGuide = $("#strategy-guide");
  strategyGuide.hidden = !(strategy || strategyFollowUp);
  strategyGuide.open = false;
  $("#strategy-answer").hidden = !strategy;
  $("#strategy-follow-up-answer").hidden = !strategyFollowUp;
  const answer = practiceAnswer(session.track, question.id);
  const answerGuide = $("#practice-answer-guide");
  answerGuide.open = false;
  strategyGuide.hidden = true;
  answerGuide.hidden = true;
  $("#practice-answer-body").replaceChildren();
  for (const paragraph of answer ?? []) {
    const text = document.createElement("p");
    text.textContent = paragraph;
    $("#practice-answer-body").append(text);
  }
  const gate = $("#answer-gate");
  const guide = currentGuide();
  if (guide && question.revealedAt) {
    guide.hidden = false;
    gate.hidden = true;
  } else if (guide) {
    gate.hidden = false;
    $("#answer-gate-text").textContent = "A model answer is available. Try the prompt first, then compare.";
    $("#reveal-answer").textContent = "Show model answer";
    delete gate.dataset.confirm;
  } else {
    gate.hidden = true;
  }
  const shape = $("#shape-reminder");
  try {
    const steps = shapeFor(session.track, question.kind ?? "Practical");
    fillList("#shape-steps", steps);
    shape.hidden = steps.length === 0;
    shape.open = false;
  } catch {
    shape.hidden = true;
  }
  $("#question-category").textContent = (question.kind ?? "Practical").toUpperCase();
  $("#rubric-text").textContent = question.rubric;
  $("#notes-input").value = question.notes ?? "";
  const printedNotes = $("#notes-print");
  if (printedNotes) printedNotes.textContent = question.notes ?? "";
  $("#confidence-select").value = question.selfReview?.confidence ?? "";
  $("#strengths-input").value = question.selfReview?.strengths ?? "";
  $("#improve-input").value = question.selfReview?.improve ?? "";
  $("#reviewed-check").checked = Boolean(question.reviewed);
  $("#rubric-details").open = Boolean(
    (question.notes ?? "").trim() ||
    question.selfReview?.confidence ||
    Object.keys(question.selfReview?.scores ?? {}).length,
  );
  renderScores(question);
  const nav = $("#question-nav");
  nav.replaceChildren();
  session.questions.forEach((item, i) => {
    const practical = (item.kind ?? "Practical") === "Practical";
    if (i === 0 || (practical && session.questions[i - 1]?.kind === "Follow-up")) {
      const heading = document.createElement("h3");
      heading.className = "agenda-section";
      heading.textContent = practical ? "Practical cases" : "Interview discussion";
      nav.append(heading);
    }
    const button = document.createElement("button");
    button.className = "question-link";
    button.type = "button";
    if (i === index) button.setAttribute("aria-current", "true");
    button.setAttribute(
      "aria-label",
      `Question ${i + 1}: ${item.title}${item.reviewed ? ", reviewed" : ""}`,
    );
    const num = document.createElement("span");
    num.className = "nav-num";
    num.textContent = String(i + 1).padStart(2, "0");
    const label = document.createElement("span");
    label.className = "nav-label";
    label.textContent = item.title;
    const check = document.createElement("span");
    check.className = "nav-check";
    check.setAttribute("aria-hidden", "true");
    check.textContent = item.reviewed ? "✓" : "";
    button.append(num, label, check);
    button.addEventListener("click", () => goToQuestion(i));
    nav.append(button);
  });
  const activeButton = nav.querySelector('[aria-current="true"]');
  if (nav.scrollWidth > nav.clientWidth) {
    const offset = activeButton.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollLeft += offset - (nav.clientWidth - activeButton.offsetWidth) / 2;
  }
  $("#progress-count").textContent =
    `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  $("#question-progress").max = total;
  $("#question-progress").value = index + 1;
  $("#agenda-heading").textContent = "Interview agenda";
  $("#previous-button").disabled = index === 0;
  $("#next-button").textContent =
    index === total - 1 ? "Finish and debrief" : "Next prompt";
  updateQuestionHint();
  renderNoteCount(question.notes);
}

function renderNoteCount(text) {
  const count = wordCount(text);
  $("#note-count").textContent = `${count} ${count === 1 ? "word" : "words"}`;
}

function currentGuide() {
  const question = activeQuestion();
  if (!question || !session) return null;
  const em = session.track === "engineering-management";
  if (em && (question.title === "Strategy" || question.title === "Strategy follow-up")) return $("#strategy-guide");
  return practiceAnswer(session.track, question.id) ? $("#practice-answer-guide") : null;
}

function updateQuestionHint() {
  const q = activeQuestion();
  if (!q) return;
  const allowance = q.minutes ?? QUESTION_MINUTES;
  const ms = liveSpentMs(q.spentMs, enteredAt, Date.now());
  const used = spentMinutes(ms);
  const hint = $("#question-time-hint");
  const text = `${allowance} min allowance · ${used} min used`;
  if (hint.textContent !== text) hint.textContent = text;
  hint.classList.toggle("over", isOverTime(ms, allowance));
}

function recordTime() {
  if (!session || enteredAt === null) return;
  const q = activeQuestion();
  if (q) q.spentMs = addTime(q, Date.now() - enteredAt);
  enteredAt = Date.now();
}

function renderScores(question) {
  const grid = $("#score-grid");
  grid.replaceChildren();
  const scores = question.selfReview?.scores ?? {};
  for (const c of criteriaFor(session.track, question.kind)) {
    const row = document.createElement("fieldset");
    row.className = "score-row";
    const legend = document.createElement("legend");
    legend.className = "score-label";
    legend.textContent = c.label;
    row.append(legend);
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "score-clear";
    clear.textContent = "Clear";
    clear.setAttribute("aria-label", `Clear score for ${c.label}`);
    clear.hidden = ![0, 1, 2].includes(scores[c.id]);
    clear.addEventListener("click", () => {
      setScore(c.id, null);
      renderScores(activeQuestion());
      grid.querySelector(`input[name="score-${c.id}"]`)?.focus();
    });
    for (const v of [0, 1, 2]) {
      const label = document.createElement("label");
      label.className = "score-option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `score-${c.id}`;
      input.value = String(v);
      input.checked = scores[c.id] === v;
      input.addEventListener("change", () => {
        setScore(c.id, v);
        clear.hidden = false;
      });
      const text = document.createElement("span");
      text.textContent = SCORE_LABELS[v];
      label.append(input, text);
      row.append(label);
    }
    row.append(clear);
    grid.append(row);
  }
}

function setScore(id, v) {
  const q = activeQuestion();
  q.selfReview = withScore(q.selfReview, id, v);
  persist();
}

function saveQuestion() {
  if (!session) return;
  const question = activeQuestion();
  question.notes = $("#notes-input").value;
  const printed = $("#notes-print");
  if (printed) printed.textContent = question.notes;
  question.selfReview = withReflection(question.selfReview, {
    confidence: $("#confidence-select").value,
    strengths: $("#strengths-input").value,
    improve: $("#improve-input").value,
  });
  question.reviewed = $("#reviewed-check").checked;
  persist();
  renderNoteCount(question.notes);
}

function goToQuestion(index) {
  if (index < 0 || index >= session.questions.length) return;
  recordTime();
  saveQuestion();
  session.currentIndex = index;
  persist();
  renderQuestion();
  const title = $("#question-title");
  title.focus({ preventScroll: true });
  const bounds = title.getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
    title.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" });
  }
  animateEntrance($(".question-content"));
}

function updateTimer() {
  if (!session) return;
  const ms = remainingMs(session);
  const seconds = Math.ceil(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  $("#timer").textContent =
    `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  $("#timer").classList.toggle("urgent", ms < 10 * 60_000);
  $("#timer-progress").value = Math.max(
    0,
    Math.min(SESSION_MINUTES, ms / 60_000),
  );
  $("#timer-progress").setAttribute("aria-valuetext", `${formatDuration(ms)} left`);
  const pace = paceFor(ms);
  const wrap = $("#timer-wrap");
  if (wrap.dataset.pace !== pace) {
    wrap.dataset.pace = pace;
    $("#pace-label").textContent = PACE_LABELS[pace];
  }
  const m = milestoneFor(ms);
  if (m < lastMilestone) {
    $("#timer-announcer").textContent = `${m === 1 ? "1 minute" : m + " minutes"} left in the session.`;
    lastMilestone = m;
  }
  updateQuestionHint();
  if (ms === 0) completeSession(true);
}

function completeSession(expired = false) {
  if (!session || session.status === "complete") return;
  settleConfirm?.(false);
  if (!sessionView.hidden) {
    recordTime();
    saveQuestion();
  }
  clearInterval(timerHandle);
  timerHandle = null;
  session.status = "complete";
  session.finishedAt = finishedAtFor(session, expired, Date.now());
  session.expired = expired;
  persist();
  const summary = summarize(session);
  try { appendHistory(localStorage, historyEntry(session, summary)); } catch {}
  enteredAt = null;
  $("#finish-summary").textContent = expired
    ? "Your two hours are up. Take a breath, then carry one useful insight into your next practice."
    : "You made time to think carefully and work through the hard parts. Let that count.";
  $("#finish-stats").replaceChildren();
  [
    [`${summary.reviewed}/${summary.total}`, "Prompts reviewed"],
    [String(summary.withNotes).padStart(2, "0"), "With notes"],
    [summary.averageScore === null ? "–" : `${summary.averageScore.toFixed(1)}/2`, "Average self-score"],
    [summary.minutesPracticed ?? 1, "Minutes practiced"],
  ].forEach(([value, label]) => {
    const stat = document.createElement("div");
    stat.className = "finish-stat";
    const number = document.createElement("strong");
    number.textContent = value;
    const caption = document.createElement("span");
    caption.textContent = label;
    stat.append(number, caption);
    $("#finish-stats").append(stat);
  });
  renderDebrief(summary);
  showView("finish");
}

function span(className, text) {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = text;
  return el;
}

function renderDebrief(summary) {
  fillList("#debrief-focus", summary.focus);
  const scored = summary.criteria.filter(c => c.scored > 0);
  $("#debrief-criteria-empty").hidden = scored.length > 0;
  const criteriaList = $("#debrief-criteria");
  criteriaList.replaceChildren();
  for (const c of scored) {
    const li = document.createElement("li");
    li.className = "debrief-criterion";
    const meter = document.createElement("meter");
    meter.className = "criterion-meter";
    meter.min = 0;
    meter.max = 2;
    meter.low = 1;
    meter.high = 1.5;
    meter.optimum = 2;
    meter.value = c.average;
    meter.setAttribute("aria-label", `${c.label}: ${c.average.toFixed(1)} of 2`);
    li.append(
      span("criterion-label", c.label),
      meter,
      span("criterion-value", `${c.average.toFixed(1)}/2 · ${c.scored} scored`),
    );
    criteriaList.append(li);
  }
  const list = $("#debrief-questions");
  list.replaceChildren();
  for (const item of summary.items) {
    const li = document.createElement("li");
    li.className = "debrief-question";
    const words = item.notesWords === 1 ? "word" : "words";
    const flags = span("dq-flags", "");
    const add = (flag, text) => {
      const f = span("dq-flag", text);
      f.dataset.flag = flag;
      flags.append(f);
    };
    if (item.reviewed) add("reviewed", "Reviewed");
    if (item.confidence === "stuck") add("stuck", "Stuck");
    if (item.revealedBeforeNotes) add("peeked", "Answer seen first");
    if (item.overTime) add("over", "Over time");
    if (item.notesWords === 0) add("empty", "No notes");
    li.append(
      span("dq-num", item.number),
      span("dq-title", item.title),
      span("dq-meta", `${item.kind} · ${item.spentMin} of ${item.allowance} min · ${item.notesWords} ${words}`),
      flags,
    );
    list.append(li);
  }
  const area = $("#debrief-text");
  area.value = toMarkdown(session, summary, activeTrackObject()?.name);
  area.hidden = true;
  $("#copy-status").textContent = "";
}

function goHome() {
  enteredAt = null;
  clearInterval(timerHandle);
  timerHandle = null;
  session = null;
  renderSelectors();
  showView("welcome");
}

$("#start-button").addEventListener("click", () => editSession());
$("#back-button").addEventListener("click", () => {
  recordTime();
  saveQuestion();
  persist();
  clearInterval(timerHandle);
  session = null;
  renderSelectors();
  showView("welcome");
  enteredAt = null;
});
$("#previous-button").addEventListener("click", () =>
  goToQuestion(session.currentIndex - 1),
);
$("#next-button").addEventListener("click", () =>
  session.currentIndex === session.questions.length - 1
    ? requestFinish()
    : goToQuestion(session.currentIndex + 1),
);
$("#finish-early").addEventListener("click", requestFinish);

async function requestFinish() {
  if (await confirmAction({
    title: "Finish the interview now?",
    text: "The timer stops and this session is marked complete. Your notes stay in the debrief.",
    accept: "Finish and debrief",
  })) completeSession(false);
}

function pauseTiming() {
  if (!session || sessionView.hidden) return;
  recordTime();
  enteredAt = null;
  persist();
}

document.addEventListener("visibilitychange", () => {
  if (!session || sessionView.hidden) return;
  if (document.visibilityState === "hidden") pauseTiming();
  else enteredAt = Date.now();
});
window.addEventListener("pagehide", pauseTiming);

$("#reveal-answer").addEventListener("click", () => {
  const q = activeQuestion();
  const gate = $("#answer-gate");
  const hasNotes = Boolean((q.notes ?? "").trim());
  if (!hasNotes && gate.dataset.confirm !== "yes") {
    $("#answer-gate-text").textContent =
      "Try it first. Even a rough outline in your notes makes the comparison useful. Select the button again to reveal anyway.";
    $("#reveal-answer").textContent = "Reveal anyway";
    gate.dataset.confirm = "yes";
    return;
  }
  Object.assign(q, revealOutcome(q.notes, Date.now()));
  persist();
  const guide = currentGuide();
  gate.hidden = true;
  if (!guide) return;
  guide.hidden = false;
  guide.open = true;
  guide.querySelector("summary")?.focus();
});

$("#copy-debrief").addEventListener("click", async () => {
  const area = $("#debrief-text");
  try {
    if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
    await navigator.clipboard.writeText(area.value);
    $("#copy-status").textContent = "Copied. Paste it into your notes.";
  } catch {
    area.hidden = false;
    area.focus();
    area.select();
    $("#copy-status").textContent = "Copying is blocked here. The text is selected, so copy it manually.";
  }
});
$("#notes-input").addEventListener("input", saveQuestion);
[
  "#confidence-select",
  "#strengths-input",
  "#improve-input",
].forEach((selector) => $(selector).addEventListener("input", saveQuestion));
$("#reviewed-check").addEventListener("input", () => {
  saveQuestion();
  const current = $('#question-nav [aria-current="true"]');
  const question = activeQuestion();
  current.querySelector(".nav-check").textContent = question.reviewed ? "✓" : "";
  current.setAttribute("aria-label", `Question ${session.currentIndex + 1}: ${question.title}${question.reviewed ? ", reviewed" : ""}`);
});
$("#return-home").addEventListener("click", goHome);
$("#new-session").addEventListener("click", () => {
  goHome();
  editSession();
});

const helpDialog = $("#help-dialog");
$("#help-button").addEventListener("click", () => openDialog(helpDialog));
$("#close-help").addEventListener("click", () => closeDialog(helpDialog));
$("#help-done").addEventListener("click", () => closeDialog(helpDialog));
helpDialog.addEventListener("click", (event) => {
  if (event.target === helpDialog) closeDialog(helpDialog);
});

renderSelectors();
