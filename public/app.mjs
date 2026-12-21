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
  isTimed,
  isPaused,
  pauseClock,
  resumeClock,
  planStatus,
  practicedMs,
  warningThreshold,
  warningText,
  documentTitle,
  leaveHint,
  notesFileName,
  APP_TITLE,
} from "./session.mjs";

import {
  readRecord,
  persistRecord,
  readLastActive,
  writeLastActive,
  RECORD_PREFIX,
  readHistory,
  archiveAttempt,
  readAttempt,
  deleteAttempt,
  ensureArchived,
  hasAttempt,
  listAttempts,
  HISTORY_LIMIT,
  ARCHIVE_LIMIT,
} from "./storage.mjs";
import { initThemeSwitch } from "./theme.mjs";
import { briefFor, criteriaFor, SCORE_LABELS, trackTag, paceState, PACE_LABELS, LEVEL_SUMMARIES, formatClock, formatDuration, shapeFor } from "./prep.mjs";
import { summarize, toMarkdown, historyEntry, attemptSummary, localDate, readiness, addTime, wordCount, isOverTime } from "./debrief.mjs";

const $ = (selector) => document.querySelector(selector);
const welcomeView = $("#welcome-view");
const sessionView = $("#session-view");
const finishView = $("#finish-view");
const historyView = $("#history-view");
let releaseEditor;
const reducedMotion = typeof matchMedia === "function"
  ? matchMedia("(prefers-reduced-motion: reduce)")
  : { matches: true };
const memoryRecords = new Map();
function deviceStorage() {
  try { return window.localStorage ?? null; } catch { return null; }
}
const lastActive = readLastActive(deviceStorage(), { tracks: tracks.map(t => t.slug), levels });
let activeTrack = lastActive?.track ?? tracks[0]?.slug;
let activeLevel = lastActive?.level ?? levels[1] ?? levels[0];

function rememberActive() {
  writeLastActive(deviceStorage(), activeTrack, activeLevel);
}
let activeTimed = true;
let lastShown = null;
let session = null;
let timerHandle = null;
let enteredAt = null;
let lastWarning = null;
let saveState = "";
let unloadGuard = false;

function onBeforeUnload(event) {
  event.preventDefault();
  event.returnValue = true;
}

function setUnloadGuard(on) {
  if (on === unloadGuard) return;
  unloadGuard = on;
  if (on) window.addEventListener("beforeunload", onBeforeUnload);
  else window.removeEventListener("beforeunload", onBeforeUnload);
}

function hasUnsavedRecords() {
  return [...memoryRecords.values()].some(r => r?.session);
}

function setEditorMessage(text = "", tone = "") {
  const message = $("#editor-message");
  message.textContent = text;
  if (tone) message.dataset.tone = tone;
  else delete message.dataset.tone;
}

function setTitle(text) {
  if (document.title !== text) document.title = text;
}

function loadRecord(key) {
  if (memoryRecords.has(key)) return memoryRecords.get(key);
  try { return readRecord(localStorage, key); }
  catch { return { nextAttempt: 0 }; }
}

function setSaveState(state) {
  if (state !== saveState) {
    saveState = state;
    const el = $("#save-state");
    if (state === "saved") {
      el.textContent = "Saved on this device";
      delete el.dataset.tone;
    } else {
      el.textContent = "Not saved on this device. Download your notes before you close this tab.";
      el.dataset.tone = "error";
    }
  }
  setUnloadGuard(hasUnsavedRecords());
}

function persist() {
  const key = recordKey(session.track, session.level);
  const storage = deviceStorage();
  if (storage && persistRecord(storage, key, session)) {
    memoryRecords.delete(key);
    setSaveState("saved");
  } else {
    memoryRecords.set(key, { session, nextAttempt: session.attempt + 1 });
    setSaveState("memory");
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
      setEditorMessage("This session is open in another tab. Return to its overview to edit here.", "error");
      return;
    }
    if (key !== recordKey() || welcomeView.hidden) return;
    setEditorMessage();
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
  tracks.forEach((track) => {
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
    button.append(title, small);
    button.addEventListener("click", () => {
      activeTrack = track.slug;
      rememberActive();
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
      rememberActive();
      renderSelectors();
      $('#level-picker [aria-checked="true"]').focus();
    });
    button.addEventListener(
      "keydown",
      radioKeyHandler(".level-option", button),
    );
    levelPicker.append(button);
  });
  $("#level-description").textContent = LEVEL_SUMMARIES[activeLevel] ?? "";
  const clockPicker = $("#clock-picker");
  clockPicker.replaceChildren();
  [
    { timed: true, key: "timed", text: "Timed · 2 h" },
    { timed: false, key: "untimed", text: "Untimed" },
  ].forEach((option) => {
    const button = document.createElement("button");
    button.className = "level-option";
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(option.timed === activeTimed));
    button.tabIndex = option.timed === activeTimed ? 0 : -1;
    button.dataset.clock = option.key;
    button.textContent = option.text;
    button.addEventListener("click", () => {
      activeTimed = option.timed;
      renderSelectors();
      $('#clock-picker [aria-checked="true"]').focus();
    });
    button.addEventListener(
      "keydown",
      radioKeyHandler(".level-option", button),
    );
    clockPicker.append(button);
  });
  $("#track-description").textContent = activeTrackObject()?.description ?? "";
  const unfinished = loadRecord(recordKey()).session;
  const open = unfinished?.status === "in-progress" && !isExpiredInProgress(unfinished);
  const start = $("#start-button");
  start.textContent = open ? "Start a new session" : "Begin session";
  start.className = open ? "button button-quiet" : "button button-primary";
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
  const past = listAttempts(history, activeTrack, activeLevel).length;
  const historyButton = $("#history-button");
  historyButton.hidden = past === 0;
  historyButton.textContent = `Past attempts (${past})`;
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
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)
    )
      return;
    event.preventDefault();
    const list = [...button.parentElement.querySelectorAll(selector)];
    let next;
    if (event.key === "Home") next = list[0];
    else if (event.key === "End") next = list[list.length - 1];
    else {
      const delta = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1;
      next = list[(list.indexOf(button) + delta + list.length) % list.length];
    }
    next.click();
  };
}

function renderResumeCallout() {
  setEditorMessage();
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
    if (expired) label.textContent = `${t.name} · ${lvl} · time is up`;
    else if (!isTimed(saved)) label.textContent = `${t.name} · ${lvl} · untimed`;
    else if (isPaused(saved)) label.textContent = `${t.name} · ${lvl} · paused, ${formatDuration(remainingMs(saved))} left`;
    else label.textContent = `${t.name} · ${lvl} · ${formatDuration(remainingMs(saved))} left`;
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
  if (view !== "session") setTitle(APP_TITLE);
  welcomeView.hidden = view !== "welcome";
  sessionView.hidden = view !== "session";
  finishView.hidden = view !== "finish";
  historyView.hidden = view !== "history";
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

/** Resolves "accept", "cancel" or "extra". Without a modal dialog it falls back to window.confirm. */
function confirmAction({ title, text, accept = "Confirm", cancel = "Cancel", extra = "", danger = false, focus = "cancel" }) {
  const dialog = $("#confirm-dialog");
  if (typeof dialog.showModal !== "function") {
    return Promise.resolve(window.confirm(`${title}\n\n${text}`) ? "accept" : "cancel");
  }
  settleConfirm?.("cancel");
  const acceptButton = $("#confirm-accept");
  const cancelButton = $("#confirm-cancel");
  const extraButton = $("#confirm-extra");
  $("#confirm-title").textContent = title;
  $("#confirm-text").textContent = text;
  acceptButton.textContent = accept;
  acceptButton.className = danger ? "button button-danger" : "button button-primary";
  if (danger) dialog.dataset.tone = "danger";
  else delete dialog.dataset.tone;
  cancelButton.textContent = cancel;
  extraButton.textContent = extra;
  extraButton.hidden = !extra;
  const opener = document.activeElement;
  return new Promise(resolve => {
    const onAccept = () => done("accept");
    const onCancel = () => done("cancel");
    const onExtra = () => done("extra");
    const onBackdrop = event => { if (event.target === dialog) done("cancel"); };
    function done(value) {
      settleConfirm = null;
      acceptButton.removeEventListener("click", onAccept);
      cancelButton.removeEventListener("click", onCancel);
      extraButton.removeEventListener("click", onExtra);
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("click", onBackdrop);
      if (dialog.open) dialog.close();
      if (opener?.isConnected && typeof opener.focus === "function") opener.focus({ preventScroll: true });
      resolve(value);
    }
    settleConfirm = done;
    acceptButton.addEventListener("click", onAccept);
    cancelButton.addEventListener("click", onCancel);
    extraButton.addEventListener("click", onExtra);
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("click", onBackdrop);
    dialog.showModal();
    (focus === "extra" && extra ? extraButton : cancelButton).focus();
  });
}

async function startNewSession(record) {
  const unfinished = record.session;
  if (isExpiredInProgress(unfinished)) {
    openSession(unfinished);
    return;
  }
  const name = activeTrackObject()?.name ?? activeTrack;
  if (unfinished?.status === "in-progress") {
    const tail = "Replacing it deletes its notes, scores and self-review from this browser. This can’t be undone.";
    const time = formatDuration(remainingMs(unfinished));
    let text;
    if (!isTimed(unfinished)) text = `Your untimed ${activeLevel} ${name} session is still open. ${tail}`;
    else if (isPaused(unfinished)) text = `Your ${activeLevel} ${name} session is paused with ${time} left. ${tail}`;
    else text = `Your ${activeLevel} ${name} session has ${time} left. ${tail}`;
    const choice = await confirmAction({
      title: "Replace your unfinished session?",
      text,
      accept: "Replace session",
      extra: "Resume session",
      danger: true,
      focus: "extra",
    });
    if (choice === "extra") {
      openSession(unfinished);
      return;
    }
    if (choice !== "accept") return;
  } else if (unfinished?.status === "complete") {
    // Reading localStorage can itself throw where site storage is blocked, so every touch stays in a try.
    let safe = false;
    try {
      safe = typeof unfinished.id === "string" && hasAttempt(localStorage, unfinished.id);
      if (!safe) {
        safe = archiveAttempt(localStorage, unfinished, historyEntry(unfinished, summarize(unfinished))).archived;
      }
    } catch {
      safe = false;
    }
    const hasNotes = (unfinished.questions ?? []).some(q =>
      [q?.notes, q?.selfReview?.strengths, q?.selfReview?.improve].some(value => String(value ?? "").trim()));
    if (!safe && hasNotes) {
      const day = localDate(unfinished.finishedAt);
      const choice = await confirmAction({
        title: "Replace your saved notes?",
        text: `The notes from your ${name} · ${activeLevel} session${day ? ` on ${day}` : ""} could not be added to past attempts, so starting again deletes them. Copy or print them first if you want to keep them.`,
        accept: "Delete notes and start",
        extra: "View notes",
        danger: true,
        focus: "extra",
      });
      if (choice === "extra") {
        showPastAttempt(unfinished, false);
        return;
      }
      if (choice !== "accept") return;
    }
  }
  const attempt = record.nextAttempt ?? 0;
  const cases = questions(activeTrack, activeLevel);
  session = createSession({
    track: activeTrack,
    level: activeLevel,
    cases,
    attempt,
    now: Date.now(),
    timed: activeTimed,
  });
  openSession(session);
}

function openSession(record) {
  session = record;
  activeTrack = session.track;
  activeLevel = session.level;
  rememberActive();
  if (isTimed(session) && remainingMs(session) <= 0) {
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
  const timed = isTimed(session);
  $("#timer-label").textContent = timed ? "Time left" : "Practiced";
  const pauseButton = $("#pause-button");
  pauseButton.hidden = !timed;
  pauseButton.textContent = isPaused(session) ? "Resume clock" : "Pause clock";
  $("#timer-tape").hidden = !timed;
  const planNow = $("#plan-now");
  planNow.hidden = !timed;
  planNow.textContent = "";
  $("#timer").classList.remove("urgent");
  showView("session");
  persist();
  renderQuestion();
  $("#question-title").focus({ preventScroll: true });
  enteredAt = isPaused(session) ? null : Date.now();
  lastWarning = undefined;
  $("#time-warning").textContent = "";
  $("#time-up").hidden = true;
  setSessionLocked(false);
  renderLeaveHint();
  updateTimer();
  clearInterval(timerHandle);
  timerHandle = setInterval(updateTimer, 1000);
}

function renderLeaveHint() {
  const el = $("#leave-hint");
  const text = session ? leaveHint(session) : "";
  if (el.textContent !== text) el.textContent = text;
}

function setSessionLocked(locked) {
  for (const selector of ["#notes-input", "#strengths-input", "#improve-input"]) $(selector).readOnly = locked;
  for (const selector of ["#confidence-select", "#reviewed-check", "#pause-button", "#reveal-answer"]) $(selector).disabled = locked;
  for (const el of document.querySelectorAll("#score-grid input, #score-grid button")) el.disabled = locked;
}

function expireSession() {
  if (!session || session.status !== "in-progress") return;
  clearInterval(timerHandle);
  timerHandle = null;
  settleConfirm?.("cancel");
  if (helpDialog.open || helpDialog.hasAttribute("open")) closeDialog(helpDialog);
  recordTime();
  enteredAt = null;
  saveQuestion();
  $("#time-warning").textContent = "";
  setSessionLocked(true);
  $("#time-up").hidden = false;
  renderLeaveHint();
  setTitle(documentTitle("time-up"));
  const heading = $("#time-up-title");
  heading.focus({ preventScroll: true });
  const bounds = heading.getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
    heading.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" });
  }
}

function downloadNotes() {
  if (!session) return;
  if (!isExpiredInProgress(session)) saveQuestion();
  const text = toMarkdown(session, summarize(session), trackNameFor(session.track));
  const name = notesFileName(session);
  const status = $("#download-status");
  const canDownload = typeof Blob === "function"
    && typeof URL !== "undefined"
    && typeof URL.createObjectURL === "function"
    && typeof HTMLAnchorElement !== "undefined"
    && "download" in HTMLAnchorElement.prototype;
  if (canDownload) {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      status.textContent = `Download started: ${name}. If nothing appeared, check your downloads or try another browser.`;
      return;
    } catch {}
  }
  const area = $("#notes-export");
  area.value = text;
  area.hidden = false;
  area.focus();
  area.select();
  if (typeof area.setSelectionRange === "function") area.setSelectionRange(0, area.value.length);
  status.textContent = "Downloading is blocked here. Your notes are shown below in Markdown, so you can select and copy them.";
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
  $("#strategy-examples").hidden = !strategy;
  const answer = practiceAnswer(session.track, question.id, session.level);
  const answerGuide = $("#practice-answer-guide");
  answerGuide.open = false;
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
  setSessionLocked(isExpiredInProgress(session));
}

function renderNoteCount(text) {
  const count = wordCount(text);
  $("#note-count").textContent = `${count} ${count === 1 ? "word" : "words"}`;
}

function currentGuide() {
  const question = activeQuestion();
  if (!question || !session) return null;
  return practiceAnswer(session.track, question.id, session.level) ? $("#practice-answer-guide") : null;
}

function updateQuestionHint() {
  const q = activeQuestion();
  if (!q) return;
  const allowance = q.minutes > 0 ? q.minutes : QUESTION_MINUTES;
  const ms = liveSpentMs(q.spentMs, enteredAt, Date.now());
  const hint = $("#question-time-hint");
  const over = isOverTime(ms, allowance);
  const text = `About ${allowance} min suggested · ${formatClock(ms)} used${over ? " · over time" : ""}`;
  if (hint.textContent !== text) hint.textContent = text;
  hint.classList.toggle("over", over);
  const bar = $("#question-time-progress");
  const max = allowance * 60;
  if (Number(bar.max) !== max) bar.max = max;
  bar.value = Math.min(max, Math.floor(ms / 1000));
  bar.classList.toggle("over", over);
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

function formatHms(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function setPace(state) {
  const wrap = $("#timer-wrap");
  if (wrap.dataset.pace === state) return;
  wrap.dataset.pace = state;
  $("#pace-label").textContent = PACE_LABELS[state];
}

function updateTimer() {
  if (!session) return;
  const now = Date.now();
  const timer = $("#timer");
  if (!isTimed(session)) {
    timer.textContent = formatHms(Math.floor(practicedMs(session, now, enteredAt) / 1000));
    timer.classList.remove("urgent");
    setTitle(documentTitle("session", { timed: false }));
    setPace("untimed");
    updateQuestionHint();
    return;
  }
  const ms = remainingMs(session, now);
  const paused = isPaused(session);
  const plan = planStatus(session, now);
  timer.textContent = formatHms(Math.ceil(ms / 1000));
  timer.classList.toggle("urgent", !paused && ms < 10 * 60_000);
  const bar = $("#timer-progress");
  bar.value = Math.max(0, Math.min(SESSION_MINUTES, ms / 60_000));
  bar.setAttribute("aria-valuetext", `${formatDuration(ms)} left${paused ? ", paused" : ""}`);
  setPace(paceState(ms, { paused, behind: plan?.behind ?? 0 }));
  if (plan) {
    const text = `Planned now: question ${plan.plannedIndex + 1} of ${session.questions.length}`;
    const planNow = $("#plan-now");
    if (planNow.textContent !== text) planNow.textContent = text;
  }
  const threshold = warningThreshold(ms);
  if (threshold !== lastWarning) {
    lastWarning = threshold;
    const warning = $("#time-warning");
    warning.textContent = warningText(threshold);
    if (threshold === null) delete warning.dataset.tone;
    else warning.dataset.tone = threshold >= 10 ? "notice" : "urgent";
  }
  setTitle(documentTitle("session", { ms, paused }));
  updateQuestionHint();
  if (!paused && ms === 0) expireSession();
}

function togglePause() {
  if (!session || !isTimed(session) || session.status !== "in-progress") return;
  const now = Date.now();
  const button = $("#pause-button");
  if (isPaused(session)) {
    session = resumeClock(session, now);
    enteredAt = now;
    button.textContent = "Pause clock";
    $("#timer-announcer").textContent = `Clock running. ${formatDuration(remainingMs(session, now))} left.`;
  } else {
    recordTime();
    session = pauseClock(session, now);
    enteredAt = null;
    button.textContent = isPaused(session) ? "Resume clock" : "Pause clock";
    if (isPaused(session)) {
      $("#timer-announcer").textContent = `Clock paused. ${formatDuration(remainingMs(session, now))} left.`;
    }
  }
  persist();
  renderLeaveHint();
  updateTimer();
  updateQuestionHint();
}

const SNAPSHOT_FAILED = "This browser is out of storage space, so the notes from this attempt were not added to past attempts. Copy or print the debrief to keep them.";
const NO_SNAPSHOT = "This session was saved before past attempts existed, so its notes can’t be added there. Copy or print the debrief to keep them.";
const HISTORY_FAILED = "This attempt could not be saved to past attempts. Copy or print the debrief to keep your notes.";

function completeSession(expired = false) {
  if (!session || session.status === "complete") return;
  settleConfirm?.("cancel");
  $("#time-up").hidden = true;
  setSessionLocked(false);
  if (isPaused(session)) session = resumeClock(session, Date.now());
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
  let status = "";
  try {
    if (!archiveAttempt(localStorage, session, historyEntry(session, summary)).archived) {
      status = typeof session.id === "string" ? SNAPSHOT_FAILED : NO_SNAPSHOT;
    }
  } catch {
    status = HISTORY_FAILED;
  }
  enteredAt = null;
  renderFinish(session, summary, "live", { status });
}

function trackNameFor(slug) {
  return tracks.find(t => t.slug === slug)?.name ?? slug;
}

function renderFinish(shown, summary, mode, { status = "", fromHistory = false } = {}) {
  lastShown = { track: shown.track, level: shown.level };
  finishView.dataset.mode = mode;
  const title = $("#finish-title");
  title.replaceChildren(
    document.createTextNode(mode === "live" ? "Session" : "Past"),
    document.createElement("br"),
  );
  const em = document.createElement("em");
  em.textContent = mode === "live" ? "complete." : "attempt.";
  title.append(em);
  if (mode === "live") {
    $("#finish-summary").textContent = shown.expired === true
      ? "Your two hours are up. Take a breath, then carry one useful insight into your next practice."
      : "You made time to think carefully and work through the hard parts. Let that count.";
  } else {
    const day = localDate(shown.finishedAt);
    $("#finish-summary").textContent =
      `${trackNameFor(shown.track)} · ${shown.level} · session ${(Number(shown.attempt) || 0) + 1}`
      + (day ? ` · ${day}` : "")
      + (shown.expired === true ? " · time ran out" : "");
  }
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
  const archiveStatus = $("#archive-status");
  const shownStatus = mode === "live" ? status : "";
  // A live region that is hidden when its text changes is not announced, so the
  // text is filled in after the view is shown and the heading also points to it.
  archiveStatus.textContent = "";
  title.setAttribute("aria-describedby", "finish-summary");
  renderDebrief(shown, summary);
  $("#new-session").hidden = mode !== "live";
  $("#finish-history").hidden = mode !== "live";
  $("#finish-back-history").hidden = !(mode === "past" && fromHistory);
  $("#print-debrief").hidden = typeof window.print !== "function";
  showView("finish");
  setTitle(mode === "live" ? documentTitle("finish") : APP_TITLE);
  if (shownStatus) {
    title.setAttribute("aria-describedby", "finish-summary archive-status");
    setTimeout(() => {
      if (finishView.dataset.mode === mode && !finishView.hidden) archiveStatus.textContent = shownStatus;
    }, 0);
  }
}

function span(className, text) {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = text;
  return el;
}

function flagChip(flag, text) {
  const chip = span("dq-flag", text);
  chip.dataset.flag = flag;
  return chip;
}

function renderDebrief(shown, summary) {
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
    const add = (flag, text) => flags.append(flagChip(flag, text));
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
    const source = shown.questions?.[item.index];
    const entries = [
      ["Notes", source?.notes],
      ["Went well", source?.selfReview?.strengths],
      ["Improve", source?.selfReview?.improve],
    ]
      .map(([label, value]) => [label, String(value ?? "").trim()])
      .filter(([, value]) => value);
    if (entries.length) {
      const notes = document.createElement("div");
      notes.className = "dq-notes";
      for (const [label, value] of entries) {
        const heading = document.createElement("p");
        heading.className = "dq-note-label";
        heading.textContent = label;
        const body = document.createElement("p");
        body.className = "dq-note-text";
        body.textContent = value;
        notes.append(heading, body);
      }
      li.append(notes);
    }
    list.append(li);
  }
  const area = $("#debrief-text");
  area.value = toMarkdown(shown, summary, tracks.find(t => t.slug === shown.track)?.name);
  area.hidden = true;
  $("#copy-status").textContent = "";
}

function showPastAttempt(shown, fromHistory) {
  renderFinish(shown, summarize(shown), "past", { fromHistory });
}

function ariaDate(day) {
  return day ? ` from ${day}` : "";
}

function showHistory(track, level, statusText = "", focusTarget = null) {
  let history = [];
  try { history = readHistory(localStorage); } catch {}
  const attempts = listAttempts(history, track, level);
  lastShown = { track, level };
  $("#history-context").textContent = `${trackNameFor(track)} · ${level}`;
  $("#history-cap").textContent =
    `History keeps the latest ${HISTORY_LIMIT} attempts for each track and level, with full notes for the latest ${ARCHIVE_LIMIT}.`;
  $("#history-status").textContent = statusText;
  $("#history-empty").hidden = attempts.length > 0;
  const list = $("#history-list");
  list.hidden = attempts.length === 0;
  list.replaceChildren();
  for (const entry of attempts) {
    const info = attemptSummary(entry);
    const li = document.createElement("li");
    li.className = "history-item";
    if (typeof info.id === "string") li.dataset.id = info.id;
    const main = document.createElement("div");
    main.className = "history-main";
    const heading = document.createElement("strong");
    heading.className = "history-date";
    heading.textContent = info.heading;
    const meta = span("history-meta", info.meta);
    const flags = span("history-flags", "");
    if (info.expired) flags.append(flagChip("expired", "Time ran out"));
    if (!info.archived) flags.append(flagChip("summary", "Summary only"));
    main.append(heading, meta, flags);
    const actions = document.createElement("div");
    actions.className = "history-actions";
    const noun = info.label.toLowerCase();
    if (info.archived && typeof info.id === "string") {
      const view = document.createElement("button");
      view.type = "button";
      view.className = "button button-quiet button-compact history-view-button";
      view.textContent = "View";
      view.setAttribute("aria-label", `View ${noun}${ariaDate(info.date)}`);
      view.addEventListener("click", () => {
        let found = null;
        try { found = readAttempt(localStorage, info.id); } catch {}
        if (found) showPastAttempt(found, true);
        else $("#history-status").textContent = "The notes for this attempt are no longer stored in this browser.";
      });
      actions.append(view);
    }
    if (typeof info.id === "string") {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "button button-quiet button-compact history-delete";
      remove.textContent = "Delete";
      remove.setAttribute("aria-label", `Delete ${noun}${ariaDate(info.date)}`);
      remove.addEventListener("click", () => deleteFromHistory(track, level, info));
      actions.append(remove);
    }
    li.append(main, actions);
    list.append(li);
  }
  showView("history");
  const target = typeof focusTarget === "function" ? focusTarget(list) : null;
  if (target && typeof target.focus === "function") target.focus();
}

async function deleteFromHistory(track, level, info) {
  const label = info.label + (info.date ? ` from ${info.date}` : "");
  const choice = await confirmAction({
    title: "Delete this attempt?",
    text: info.archived
      ? `${label} and its notes, scores and debrief will be removed from this browser. This can’t be undone.`
      : `${label} will be removed from past attempts and from your recent results. This can’t be undone.`,
    accept: "Delete attempt",
    cancel: "Cancel",
    danger: true,
  });
  if (choice !== "accept") return;
  const ids = [...$("#history-list").children].map(li => li.dataset.id);
  const at = ids.indexOf(info.id);
  const neighbour = ids[at + 1] ?? ids[at - 1];
  let status = "Attempt deleted.";
  try {
    deleteAttempt(localStorage, info.id);
  } catch {
    status = "This attempt could not be deleted. Try again.";
  }
  const key = recordKey(track, level);
  const held = memoryRecords.get(key);
  if (held?.session?.id === info.id) {
    memoryRecords.set(key, { nextAttempt: held.session.attempt + 1 });
    setUnloadGuard(hasUnsavedRecords());
  }
  showHistory(track, level, status, rows => {
    const row = neighbour === undefined
      ? null
      : [...rows.children].find(li => li.dataset.id === neighbour);
    return row?.querySelector("button") ?? $("#history-title");
  });
}

function goHome() {
  enteredAt = null;
  clearInterval(timerHandle);
  timerHandle = null;
  session = null;
  lastWarning = undefined;
  $("#time-warning").textContent = "";
  delete $("#time-warning").dataset.tone;
  $("#time-up").hidden = true;
  setSessionLocked(false);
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
$("#pause-button").addEventListener("click", togglePause);
$("#time-up-continue").addEventListener("click", () => completeSession(true));
$("#download-notes").addEventListener("click", downloadNotes);

async function requestFinish() {
  if (!session) return;
  if (isExpiredInProgress(session)) {
    completeSession(true);
    return;
  }
  const text = isTimed(session)
    ? `${formatDuration(remainingMs(session))} left on the clock. Finishing stops the timer and marks this session complete, so you can’t resume it. Your notes stay in past attempts.`
    : "Finishing marks this untimed session complete, so you can’t resume it. Your notes stay in past attempts.";
  const choice = await confirmAction({
    title: "Finish the session now?",
    text,
    accept: "Finish and debrief",
    cancel: "Keep going",
  });
  if (choice === "accept") completeSession(false);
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
  else if (enteredAt === null && !isPaused(session) && !isExpiredInProgress(session)) enteredAt = Date.now();
});
window.addEventListener("pagehide", pauseTiming);
// Without Web Locks another tab can edit the same session, so a change to its record ends this tab's edit.
window.addEventListener("storage", event => {
  if (navigator.locks || !session || sessionView.hidden) return;
  if (event.key !== null && event.key !== RECORD_PREFIX + recordKey(session.track, session.level)) return;
  goHome();
  setEditorMessage("This session changed in another tab. Resume it here to keep editing in this tab.", "error");
});
window.addEventListener("pageshow", () => {
  if (!session || sessionView.hidden || isPaused(session) || isExpiredInProgress(session)) return;
  if (enteredAt === null) enteredAt = Date.now();
});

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
$("#history-button").addEventListener("click", () => showHistory(activeTrack, activeLevel));
$("#finish-history").addEventListener("click", () => {
  const pair = session ?? lastShown ?? { track: activeTrack, level: activeLevel };
  showHistory(pair.track, pair.level);
});
$("#finish-back-history").addEventListener("click", () => {
  const pair = lastShown ?? { track: activeTrack, level: activeLevel };
  showHistory(pair.track, pair.level);
});
$("#history-back").addEventListener("click", goHome);
$("#print-debrief").addEventListener("click", () => {
  if (typeof window.print === "function") window.print();
});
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

for (const t of tracks) {
  for (const l of levels) {
    try { ensureArchived(localStorage, recordKey(t.slug, l), s => historyEntry(s, summarize(s))); } catch {}
  }
}

renderSelectors();
initThemeSwitch();
