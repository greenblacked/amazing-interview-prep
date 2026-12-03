import { tracks, levels, questions, practiceAnswer } from "./bank.mjs";
import {
  createSession,
  remainingMs,
  SESSION_MINUTES,
  QUESTION_MINUTES,
  warningThreshold,
  warningText,
  formatDuration,
  documentTitle,
  resumableSessions,
  notesMarkdown,
  notesFileName,
} from "./session.mjs";

import {
  readRecord,
  saveRecord,
  readLastActive,
  writeLastActive,
  listSessions,
} from "./storage.mjs";
const $ = (selector) => document.querySelector(selector);
const welcomeView = $("#welcome-view");
const sessionView = $("#session-view");
const finishView = $("#finish-view");
let releaseEditor;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const memoryRecords = new Map();
// Reading window.localStorage can itself throw in some privacy modes.
function deviceStorage() {
  try { return window.localStorage ?? null; }
  catch { return null; }
}

const lastActive = readLastActive(deviceStorage(), {
  tracks: tracks.map((t) => t.slug),
  levels,
});
let activeTrack = lastActive?.track ?? tracks[0]?.slug;
let activeLevel = lastActive?.level ?? levels[1] ?? levels[0];
let session = null;
let timerHandle = null;
let lastWarning = null;
let titleMinute = null;
let saveState = null;

function rememberActive() {
  writeLastActive(deviceStorage(), activeTrack, activeLevel);
}

function trackName(slug) {
  return tracks.find((t) => t.slug === slug)?.name ?? slug;
}

function loadRecord(key) {
  if (memoryRecords.has(key)) return memoryRecords.get(key);
  try { return readRecord(deviceStorage(), key); }
  catch { return { nextAttempt: 0 }; }
}

function setSaveState(state) {
  if (state === saveState) return;
  saveState = state;
  const memory = state === "memory";
  const label = $("#save-state");
  label.textContent = memory ? "Not saved on this device" : "Saved on this device";
  if (memory) label.dataset.tone = "error";
  else delete label.dataset.tone;
  $("#notes-privacy").textContent = memory ? "ONLY IN THIS TAB" : "PRIVATE TO THIS DEVICE";
  $("#download-notes").hidden = !memory;
  $("#privacy-note").textContent = memory
    ? "Your notes were not saved on this device. Download them before you close this tab."
    : "Your notes stay in this browser, on this device.";
}

function persist() {
  const key = recordKey(session.track, session.level);
  if (saveRecord(deviceStorage(), key, session)) {
    memoryRecords.delete(key);
    setSaveState("saved");
  } else {
    memoryRecords.set(key, { session, nextAttempt: session.attempt + 1 });
    setSaveState("memory");
  }
}

function downloadNotes() {
  if (!session) return;
  const blob = new Blob(
    [notesMarkdown(session, { trackName: trackName(session.track) })],
    { type: "text/markdown;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob);
  if ("download" in HTMLAnchorElement.prototype) {
    const link = document.createElement("a");
    link.href = url;
    link.download = notesFileName(session);
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
  } else {
    window.open(url, "_blank", "noopener");
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function editSession(resume = false) {
  const key = recordKey();
  const enter = () => {
    const record = loadRecord(key);
    if (resume) {
      if (record.session?.status !== "in-progress") return renderResumeCallout();
      openSession(record.session);
    } else startNewSession(record);
  };
  if (!navigator.locks) return enter();
  await navigator.locks.request("interview:editor:" + key, { ifAvailable: true }, async lock => {
    if (!lock) {
      const message = $("#editor-message");
      message.textContent = "This session is already open in another tab. Leave it there first, then try again here.";
      message.dataset.tone = "error";
      return;
    }
    if (key !== recordKey() || welcomeView.hidden) return;
    $("#editor-message").textContent = "";
    delete $("#editor-message").dataset.tone;
    const closed = new Promise(resolve => { releaseEditor = resolve; });
    try {
      enter();
      if (!sessionView.hidden) await closed;
    } finally {
      releaseEditor = null;
    }
  });
}

function recordKey(track = activeTrack, level = activeLevel) {
  return `${track}:${level}`;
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
    small.textContent =
      index < 3
        ? ["PEOPLE + DELIVERY", "PROBLEM SOLVING", "ARCHITECTURE"][index]
        : ["DATA + QUERIES", "OBJECT DESIGN", "AI WORKFLOWS"][index - 3] ||
          "PRACTICE";
    const glyph = document.createElement("span");
    glyph.className = "track-glyph";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = ["↗", "⌘", "◌", "▦", "◇", "✳"][index % 6];
    button.append(title, small, glyph);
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
  $("#track-description").textContent = activeTrackObject()?.description ?? "";
  $("#start-button").textContent = "Begin session";
  renderResumeCallout();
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
  const message = $("#editor-message");
  message.textContent = "";
  delete message.dataset.tone;
  const callout = $("#resume-callout");
  const entries = new Map();
  for (const entry of listSessions(deviceStorage())) entries.set(entry.key, entry);
  for (const [key, record] of memoryRecords) {
    if (record.session) entries.set(key, { key, session: record.session });
  }
  const slugs = tracks.map((t) => t.slug);
  const known = [...entries.values()].filter(
    ({ session: s }) => s && slugs.includes(s.track) && levels.includes(s.level),
  );
  const resumable = resumableSessions(known);
  if (resumable.length === 0) {
    callout.hidden = true;
    callout.replaceChildren();
    return;
  }
  callout.hidden = false;
  const title = document.createElement("p");
  title.className = "resume-title";
  title.textContent = "Pick up where you left off";
  const list = document.createElement("ul");
  list.className = "resume-list";
  for (const { session: s } of resumable) {
    const item = document.createElement("li");
    const text = document.createElement("span");
    text.textContent =
      `Unfinished ${trackName(s.track)}, ${s.level} session · ${formatDuration(remainingMs(s))} left.`;
    const resume = document.createElement("button");
    resume.type = "button";
    resume.className = "resume-button";
    resume.textContent = "Resume";
    resume.setAttribute("aria-label", `Resume ${trackName(s.track)}, ${s.level} session`);
    resume.addEventListener("click", () => {
      activeTrack = s.track;
      activeLevel = s.level;
      rememberActive();
      renderSelectors();
      editSession(true);
    });
    item.append(text, resume);
    list.append(item);
  }
  callout.replaceChildren(title, list);
}

function showView(view) {
  if (view !== "session") releaseEditor?.();
  welcomeView.hidden = view !== "welcome";
  sessionView.hidden = view !== "session";
  finishView.hidden = view !== "finish";
  if (view !== "session") document.title = documentTitle(view);
  const section = document.getElementById(view + "-view");
  if (view !== "session") section.querySelector("h1").focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "instant" });
  animateEntrance(section);
}

function animateEntrance(element) {
  element.getAnimations().forEach(animation => animation.cancel());
  if (reducedMotion.matches) return;
  element.animate(
    [{ opacity: 0.78, transform: "translateY(5px)" }, { opacity: 1, transform: "translateY(0)" }],
    { duration: 190, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}

function startNewSession(record) {
  const unfinished = record.session;
  if (unfinished?.status === "in-progress" && remainingMs(unfinished) > 0) {
    const confirmed = window.confirm(
      "Replace your unfinished session? Its notes and self-review will be lost.",
    );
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
  rememberActive();
  if (remainingMs(session) <= 0) {
    completeSession(true);
    return;
  }
  setSessionLocked(false);
  $("#time-up").hidden = true;
  $("#time-warning").textContent = "";
  lastWarning = null;
  titleMinute = null;
  $("#session-track-label").textContent = trackName(session.track);
  $("#session-level-label").textContent = session.level;
  $("#attempt-number").textContent = String(session.attempt + 1).padStart(
    2,
    "0",
  );
  showView("session");
  persist();
  renderQuestion();
  $("#question-title").focus({ preventScroll: true });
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
  answerGuide.hidden = !answer;
  $("#practice-answer-body").replaceChildren();
  for (const paragraph of answer ?? []) {
    const text = document.createElement("p");
    text.textContent = paragraph;
    $("#practice-answer-body").append(text);
  }
  $("#question-category").textContent = (question.kind ?? "Practical").toUpperCase();
  $("#rubric-text").textContent = question.rubric;
  $("#notes-input").value = question.notes ?? "";
  $("#confidence-select").value = question.selfReview?.confidence ?? "";
  $("#strengths-input").value = question.selfReview?.strengths ?? "";
  $("#improve-input").value = question.selfReview?.improve ?? "";
  $("#reviewed-check").checked = Boolean(question.reviewed);
  $("#rubric-details").open = false;
  const nav = $("#question-nav");
  nav.replaceChildren();
  session.questions.forEach((item, i) => {
    const practical = (item.kind ?? "Practical") === "Practical";
    if (i === 0 || (practical && session.questions[i - 1]?.kind === "Follow-up")) {
      const heading = document.createElement("strong");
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
    index === total - 1 ? "Review and finish" : "Next prompt";
  $("#question-time-hint").textContent =
    `${question.minutes ?? QUESTION_MINUTES} minutes for this prompt.`;
  $("#rail-current-title").textContent = question.title;
  $("#note-count").textContent =
    `${wordCount(question.notes)} ${wordCount(question.notes) === 1 ? "word" : "words"}`;
}

function wordCount(text = "") {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function saveQuestion() {
  if (!session) return;
  const question = activeQuestion();
  question.notes = $("#notes-input").value;
  question.selfReview = {
    confidence: $("#confidence-select").value,
    strengths: $("#strengths-input").value,
    improve: $("#improve-input").value,
  };
  question.reviewed = $("#reviewed-check").checked;
  persist();
  $("#note-count").textContent =
    `${wordCount(question.notes)} ${wordCount(question.notes) === 1 ? "word" : "words"}`;
}

function goToQuestion(index) {
  if (index < 0 || index >= session.questions.length) return;
  saveQuestion();
  session.currentIndex = index;
  persist();
  renderQuestion();
  const title = $("#question-title");
  title.focus({ preventScroll: true });
  const bounds = title.getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
    title.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "instant" : "smooth" });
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
  const threshold = warningThreshold(ms);
  if (threshold !== lastWarning) {
    lastWarning = threshold;
    $("#time-warning").textContent = threshold ? warningText(threshold) : "";
  }
  const minute = Math.ceil(ms / 60_000);
  if (minute !== titleMinute) {
    titleMinute = minute;
    document.title = documentTitle("session", ms);
  }
  if (ms === 0) expireSession();
}

function setSessionLocked(locked) {
  if (locked) sessionView.dataset.locked = "true";
  else delete sessionView.dataset.locked;
  for (const selector of [".session-topline", ".workspace"]) {
    const region = sessionView.querySelector(selector);
    if (!region) continue;
    if ("inert" in HTMLElement.prototype) region.inert = locked;
    // Fallback for browsers without inert support.
    region.querySelectorAll("button, input, select, textarea").forEach((control) => {
      control.disabled = locked;
    });
  }
}

function finalizeSession(expired) {
  if (!sessionView.hidden) saveQuestion();
  clearInterval(timerHandle);
  timerHandle = null;
  session.status = "complete";
  session.finishedAt = Date.now();
  session.expired = expired;
  persist();
}

function expireSession() {
  if (!session) return;
  if (sessionView.hidden) {
    completeSession(true);
    return;
  }
  if (finishDialog.open) {
    finishOpener = null;
    if (typeof finishDialog.close === "function") finishDialog.close();
    else finishDialog.removeAttribute("open");
  }
  if (helpDialog.open) closeHelp();
  finalizeSession(true);
  setSessionLocked(true);
  $("#time-warning").textContent = "";
  $("#time-up-text").textContent = saveState === "memory"
    ? "Your notes are kept in this tab only. Continue to download them before you close it."
    : "Your notes are saved on this device.";
  $("#time-up").hidden = false;
  document.title = documentTitle("time-up");
  $("#time-up-title").focus();
}

function completeSession(expired = false) {
  if (!session) return;
  finalizeSession(expired);
  showFinish();
}

function showFinish() {
  if (!session) return;
  const reviewed = session.questions.filter((q) => q.reviewed).length;
  const notes = session.questions.filter((q) => (q.notes ?? "").trim()).length;
  $("#finish-summary").textContent = session.expired
    ? "Your two hours are up. Take a breath, then carry one useful insight into your next practice."
    : "You made time to think carefully and work through the hard parts. Let that count.";
  $("#finish-stats").replaceChildren();
  const minutesPracticed = Math.max(
    1,
    Math.round((session.finishedAt - session.startedAt) / 60_000),
  );
  [
    [String(reviewed).padStart(2, "0"), "PROMPTS REVIEWED"],
    [String(notes).padStart(2, "0"), "WITH NOTES"],
    [Math.min(SESSION_MINUTES, minutesPracticed), "MINUTES PRACTICED"],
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
  showView("finish");
}

function goHome() {
  clearInterval(timerHandle);
  timerHandle = null;
  session = null;
  renderSelectors();
  showView("welcome");
}

$("#start-button").addEventListener("click", () => editSession());
$("#back-button").addEventListener("click", () => {
  saveQuestion();
  persist();
  clearInterval(timerHandle);
  session = null;
  renderSelectors();
  showView("welcome");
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
$("#time-up-continue").addEventListener("click", showFinish);
$("#download-notes").addEventListener("click", downloadNotes);
$("#finish-download").addEventListener("click", downloadNotes);
addEventListener("beforeunload", (event) => {
  if (saveState === "memory" && memoryRecords.size > 0) {
    event.preventDefault();
    event.returnValue = "";
  }
});

const finishDialog = $("#finish-dialog");
let finishOpener = null;

function requestFinish() {
  if (!session) return;
  const ms = remainingMs(session);
  if (ms <= 0) return completeSession(true);
  const text = `You have ${formatDuration(ms)} left. A finished session can't be resumed.`;
  if (typeof finishDialog.showModal !== "function") {
    if (window.confirm(`End this session now? ${text}`)) completeSession(false);
    return;
  }
  finishOpener = document.activeElement;
  $("#finish-dialog-text").textContent = text;
  finishDialog.showModal();
  $("#finish-cancel").focus();
}

$("#finish-cancel").addEventListener("click", () => finishDialog.close());
$("#finish-confirm").addEventListener("click", () => {
  finishDialog.close();
  completeSession(false);
});
finishDialog.addEventListener("close", () => {
  if (!sessionView.hidden) finishOpener?.focus?.();
  finishOpener = null;
});
finishDialog.addEventListener("click", (event) => {
  if (event.target === finishDialog) finishDialog.close();
});
$("#notes-input").addEventListener("input", saveQuestion);
[
  "#confidence-select",
  "#strengths-input",
  "#improve-input",
].forEach((selector) => $(selector).addEventListener("input", saveQuestion));
$("#reviewed-check").addEventListener("change", () => {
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
function openHelp() {
  if (typeof helpDialog.showModal === "function") helpDialog.showModal();
  else helpDialog.setAttribute("open", "");
}
function closeHelp() {
  if (typeof helpDialog.close === "function") helpDialog.close();
  else helpDialog.removeAttribute("open");
}
$("#help-button").addEventListener("click", openHelp);
$("#close-help").addEventListener("click", closeHelp);
$("#help-done").addEventListener("click", closeHelp);
helpDialog.addEventListener("click", (event) => {
  if (event.target === helpDialog) closeHelp();
});

renderSelectors();
