import { tracks, levels } from "./bank.mjs";

export const SCORE_LABELS = Object.freeze(["Missed", "Partly", "Clearly"]);

export const LEVEL_SUMMARIES = Object.freeze({
  Junior: "Solid fundamentals: a clear baseline, one worked example and a tested edge case.",
  "Mid-level": "Own the solution end to end: compare options, defend the choice and test the risky case.",
  Senior: "Lead under ambiguity: name the deciding assumption, plan for scale and failure, and set review criteria.",
});

export const PACE_LABELS = Object.freeze({
  steady: "On pace",
  behind: "Behind plan",
  wrap: "Last 30 minutes",
  final: "Final 10 minutes",
  done: "Time is up",
  paused: "Clock paused",
  untimed: "Untimed",
});

/** Pace state for the session clock, from the milliseconds left. */
export function paceFor(ms) {
  if (ms <= 0) return "done";
  if (ms <= 10 * 60_000) return "final";
  if (ms <= 30 * 60_000) return "wrap";
  return "steady";
}

/** Pace state shown on the clock: untimed and paused win, then time left, then the plan. */
export function paceState(ms, { timed = true, paused = false, behind = 0 } = {}) {
  if (!timed) return "untimed";
  if (paused) return "paused";
  const base = paceFor(ms);
  return base === "steady" && behind >= 1 ? "behind" : base;
}

/** Running clock text: m:ss below an hour, h:mm:ss from an hour. */
export function formatClock(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function formatDuration(ms) {
  if (!(ms > 0)) return "0 min";
  if (ms < 60_000) return "under 1 min";
  const m = Math.floor(ms / 60_000);
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${m} min`;
  return rem === 0 ? `${h} h` : `${h} h ${rem} min`;
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export const briefs = deepFreeze({
  "engineering-management": {
    tag: "PEOPLE + DELIVERY",
    focus: "Show how you make decisions that involve people, trade-offs and results, and how you know they worked.",
    assess: [
      "A clear story with real stakes, not a list of responsibilities",
      "What you personally decided, separate from what the team did",
      "Evidence that the outcome changed, in numbers or observed behavior",
      "Honest reflection on what you would do differently",
    ],
    structure: [
      "Situation and stakes",
      "Your decision and who owned it",
      "What you did",
      "Outcome with evidence",
      "What would change your mind",
    ],
    discussionShape: [
      "Situation and stakes",
      "Your decision and who owned it",
      "What you did",
      "Outcome with evidence",
      "What would change your mind",
    ],
    practicalShape: [
      "Stakeholders and decision owner",
      "Your plan and first step",
      "Risks, signals and escalation",
      "How you check the outcome",
      "Follow-up and communication",
    ],
    pitfalls: [
      "Saying we throughout, so your own decision stays invisible",
      "Ending on activity instead of a measurable result",
      "Skipping the people cost of the decision",
    ],
    levels: {
      Junior: "A clear, honest account of one situation, with your own part named and a lesson you actually took from it.",
      "Mid-level": "Owns a team-level decision, weighs the people and delivery trade-offs, and follows up on the outcome unprompted.",
      Senior: "Frames the situation across teams, quantifies impact, anticipates second-order effects and decides under real uncertainty.",
    },
  },
  coding: {
    tag: "PROBLEM SOLVING",
    focus: "Turn an ambiguous problem into a correct, tested solution while reasoning about cost out loud.",
    assess: [
      "Questions that pin down input, output and constraints before coding",
      "A working baseline before any optimization",
      "Complexity derived from the code, not recited",
      "Tests that target boundaries and failure cases",
    ],
    structure: [
      "Restate and clarify",
      "Work a small example",
      "Baseline solution",
      "Optimize",
      "Derive complexity",
      "Test edge cases",
    ],
    discussionShape: [
      "State the core idea",
      "Work a small example or counterexample",
      "Time and space cost",
      "When the idea stops working",
    ],
    pitfalls: [
      "Starting to code before the problem is pinned down",
      "Jumping to a clever approach with no working baseline",
      "Stopping after the happy path without testing boundaries",
    ],
    levels: {
      Junior: "A correct, readable baseline, with clarifying questions asked and your reasoning spoken as you go.",
      "Mid-level": "Chooses between approaches with stated trade-offs and tests the tricky cases without being asked.",
      Senior: "Frames the problem, quantifies cost at scale, anticipates failure and change, and commits to a design under uncertainty.",
    },
  },
  "system-design": {
    tag: "ARCHITECTURE",
    focus: "Design a system from requirements to failure handling, sizing it with numbers and naming what you trade away.",
    assess: [
      "Requirements and non-goals agreed before any boxes are drawn",
      "Back-of-envelope sizing that drives the design",
      "A traceable request path through named components",
      "Failure modes with a recovery story for each",
    ],
    structure: [
      "Requirements and non-goals",
      "Capacity estimate",
      "API and data model",
      "Components and request path",
      "Failure modes and recovery",
      "Trade-offs and evolution",
    ],
    discussionShape: [
      "The requirement that drives the answer",
      "Your choice and the main alternative",
      "The trade-off, made explicit",
      "How it fails and recovers",
    ],
    pitfalls: [
      "Drawing a familiar architecture without tying it to requirements",
      "Naming technologies without saying why they fit",
      "Designing only the happy path",
    ],
    levels: {
      Junior: "A sensible end-to-end sketch that meets the stated requirements, with the main components explained plainly.",
      "Mid-level": "Sizes the load, picks a data model on purpose and states the trade-offs and one failure mode unprompted.",
      Senior: "Frames goals and non-goals, quantifies bottlenecks, plans for failure and growth, and decides between options with open unknowns.",
    },
  },
  sql: {
    tag: "DATA + QUERIES",
    focus: "Write queries that are correct on messy data, and explain how you would check them and make them fast.",
    assess: [
      "The grain of each table stated before writing joins",
      "A correct result on a small example you predicted first",
      "Deliberate handling of NULLs, duplicates and ties",
      "Reasoning about indexes and the query plan",
    ],
    structure: [
      "Grain and schema",
      "Predict a tiny example",
      "Write the query",
      "NULLs, duplicates and ties",
      "Indexes and plan",
      "Validate the result",
    ],
    discussionShape: [
      "What the SQL does, precisely",
      "NULLs, duplicates and ties",
      "Effect on the plan and cost",
      "How you would check the result",
    ],
    pitfalls: [
      "Joining before checking the grain, which silently multiplies rows",
      "Treating NULL like an ordinary value in comparisons",
      "Calling a query done without checking its output",
    ],
    levels: {
      Junior: "A correct query for the stated case, with joins and grouping explained in plain words.",
      "Mid-level": "Handles NULLs, duplicates and ties unprompted and picks window functions or joins on purpose.",
      Senior: "Frames the data model, quantifies scan cost, anticipates schema change and data drift, and validates against the plan.",
    },
  },
  "low-level-design": {
    tag: "OBJECT DESIGN",
    focus: "Model a small system with a clear interface and protected state, then show it survives change.",
    assess: [
      "Use cases that decide what the interface must offer",
      "A small public surface that hides its internals",
      "Invariants named and enforced where state changes",
      "An extension story that does not rewrite the core",
    ],
    structure: [
      "Use cases",
      "Public interface",
      "State and invariants",
      "Implementation sketch",
      "Extension and change",
      "Tests for risky transitions",
    ],
    discussionShape: [
      "The modelling choice",
      "The invariant it protects",
      "A small example",
      "How it handles change",
    ],
    pitfalls: [
      "Starting with classes before the use cases are listed",
      "Exposing mutable state that breaks the invariants",
      "Adding patterns that nothing in the problem needs",
    ],
    levels: {
      Junior: "A workable set of classes covering the main use cases, with responsibilities explained simply.",
      "Mid-level": "Names invariants, keeps the interface small and tests the risky state transitions unprompted.",
      Senior: "Frames the design around likely change, quantifies the cost of each abstraction and decides where flexibility is worth it.",
    },
  },
  "ai-coding": {
    tag: "AI WORKFLOWS",
    focus: "Use an AI assistant as a fast but untrusted collaborator, with checks that prove its work before you ship it.",
    assess: [
      "A task scoped small enough to verify",
      "A brief that states constraints and what done means",
      "Checks that exist before the output is trusted",
      "A critical read of the diff, including what to reject",
    ],
    structure: [
      "Scope the task",
      "Write a bounded brief",
      "Write checks first",
      "Review the diff",
      "Verify behavior",
      "Release and rollback criteria",
    ],
    discussionShape: [
      "Scope of the assistant’s task",
      "How you verify the output",
      "What you would reject and why",
      "When you would not use an assistant",
    ],
    pitfalls: [
      "Accepting a large diff because it looks plausible",
      "Letting the assistant write the tests that judge its own code",
      "Shipping with no plan for rolling back",
    ],
    levels: {
      Junior: "A small, well-described task with an assistant, reviewed line by line and run before it is accepted.",
      "Mid-level": "Writes the checks first, catches subtle defects in the diff and decides what to hand to the assistant.",
      Senior: "Frames the workflow for a team, quantifies risk, anticipates failure modes of generated code and sets release gates.",
    },
  },
});

export function briefFor(track, level) {
  if (!Object.hasOwn(briefs, track) || !levels.includes(level)) {
    throw new RangeError("Unknown interview track or level");
  }
  const { tag, focus, assess, structure, pitfalls, levels: bars } = briefs[track];
  return { tag, focus, assess, structure, pitfalls, bar: bars[level] };
}

/** Answer outline for a prompt kind: spoken prompts get the discussion shape. */
export function shapeFor(track, kind) {
  if (!Object.hasOwn(briefs, track)) throw new RangeError("Unknown interview track");
  return kind === "Discussion" || kind === "Follow-up"
    ? briefs[track].discussionShape
    : (briefs[track].practicalShape ?? briefs[track].structure);
}

export function trackTag(track) {
  return Object.hasOwn(briefs, track) ? briefs[track].tag : "PRACTICE";
}

export const criteria = deepFreeze({
  "engineering-management": {
    discussion: [
      { id: "structure", label: "Clear story: situation, decision, result" },
      { id: "ownership", label: "Your own role and decision" },
      { id: "evidence", label: "Evidence and measurable outcome" },
      { id: "reflection", label: "Reflection and what would change it" },
    ],
    practical: [
      { id: "stakeholders", label: "Stakeholders and decision owners" },
      { id: "plan", label: "Concrete plan with a next step" },
      { id: "risk", label: "Risks, signals and escalation" },
      { id: "followthrough", label: "How you check the outcome" },
    ],
  },
  coding: {
    discussion: [
      { id: "concept", label: "Correct core idea" },
      { id: "example", label: "Concrete example or counterexample" },
      { id: "cost", label: "Time and space reasoning" },
    ],
    practical: [
      { id: "clarify", label: "Clarifies input and edge cases" },
      { id: "correct", label: "Correct, readable solution" },
      { id: "complexity", label: "Complexity derived, not guessed" },
      { id: "tests", label: "Tests boundaries and failures" },
    ],
  },
  "system-design": {
    discussion: [
      { id: "reasoning", label: "Reasoned from requirements" },
      { id: "tradeoffs", label: "Trade-offs made explicit" },
      { id: "failure", label: "Failure behavior considered" },
    ],
    practical: [
      { id: "scope", label: "Requirements and non-goals" },
      { id: "capacity", label: "Capacity and bottleneck sizing" },
      { id: "design", label: "Components and request path" },
      { id: "resilience", label: "Failure modes and recovery" },
    ],
  },
  sql: {
    discussion: [
      { id: "semantics", label: "Correct SQL semantics" },
      { id: "data-edges", label: "NULLs, duplicates and ties" },
      { id: "performance", label: "Performance reasoning" },
    ],
    practical: [
      { id: "grain", label: "Grain and schema understood" },
      { id: "query", label: "Correct query" },
      { id: "edges", label: "Handles NULLs, duplicates and ties" },
      { id: "validate", label: "Validates result and plan" },
    ],
  },
  "low-level-design": {
    discussion: [
      { id: "modelling", label: "Sound modelling choice" },
      { id: "invariants", label: "Invariants named" },
      { id: "change", label: "Handles change and extension" },
    ],
    practical: [
      { id: "interface", label: "Clear public interface" },
      { id: "state", label: "State and invariants" },
      { id: "implementation", label: "Working implementation sketch" },
      { id: "tests", label: "Tests risky transitions" },
    ],
  },
  "ai-coding": {
    discussion: [
      { id: "scoping", label: "Scopes the assistant’s task" },
      { id: "verification", label: "Independent verification" },
      { id: "judgement", label: "Judgement on what to reject" },
    ],
    practical: [
      { id: "brief", label: "Bounded, specific brief" },
      { id: "checks", label: "Checks written before trusting output" },
      { id: "review", label: "Reviews the diff critically" },
      { id: "release", label: "Release and rollback criteria" },
    ],
  },
});

const NO_CRITERIA = Object.freeze([]);

/** Lenient on purpose: legacy or corrupted sessions must still render. */
export function criteriaFor(track, kind) {
  if (!Object.hasOwn(criteria, track)) return NO_CRITERIA;
  const group = criteria[track];
  return kind === "Discussion" || kind === "Follow-up" ? group.discussion : group.practical;
}

// Keep the bank's track list and the briefs in step.
for (const { slug } of tracks) {
  if (!Object.hasOwn(briefs, slug) || !Object.hasOwn(criteria, slug)) {
    throw new Error(`Missing prep content for track ${slug}`);
  }
}
