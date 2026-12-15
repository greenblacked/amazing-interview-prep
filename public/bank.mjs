import { practiceCases } from "./practice-cases.mjs";

export const levels = ["Junior", "Mid-level", "Senior"];

export const tracks = [
  {
    slug: "engineering-management",
    name: "Engineering management",
    description:
      "Practice coaching, delivery decisions, and incident leadership.",
  },
  {
    slug: "coding",
    name: "Coding",
    description:
      "Implement algorithms, reason about cost, and test edge cases.",
  },
  {
    slug: "system-design",
    name: "System design",
    description:
      "Design services under real capacity and reliability constraints.",
  },
  {
    slug: "sql",
    name: "SQL",
    description: "Write queries and defend their behavior on difficult data.",
  },
  {
    slug: "low-level-design",
    name: "Low-level design",
    description:
      "Model interfaces, invariants, and changes in application behavior.",
  },
  {
    slug: "ai-coding",
    name: "AI coding",
    description:
      "Guide an assistant through implementation and verify its work.",
  },
];

// Rows contain an original scenario, observable review criteria, and optional related practice.
const bank = {
  "engineering-management": [
    [
      "The release nobody owns",
      "A mobile launch has a fixed marketing date. Two teams each believe the other owns rollback. Plan the conversation and the launch decision.",
      "Names a decision owner, a rollback signal, and a rehearsal before launch.",
    ],
    [
      "Feedback after an outage",
      "A capable engineer skipped a rollout step during an incident. They now avoid deployments. Open a private feedback conversation.",
      "Separates observed behavior from intent, asks what made the step hard, and offers a supported next rollout.",
    ],
    [
      "The interrupt queue",
      "Support interrupts consume two days per engineer each week. Product wants the same roadmap. Negotiate an operating change.",
      "Quantifies lost capacity, creates a triage owner, and checks whether urgent customer work still gets served.",
    ],
    [
      "Promotion evidence",
      "An engineer wants promotion after leading a migration. Peers report that key decisions were hard to follow. Prepare the review conversation.",
      "Uses level criteria, gives specific evidence, and agrees on observable opportunities for growth.",
    ],
    [
      "An inherited pager",
      "A departing team hands over a service with no runbook and three noisy alerts. Decide when your team can accept on-call ownership.",
      "Defines acceptance criteria, shadow coverage, alert quality, and a named owner during transition.",
    ],
    [
      "A divided design review",
      "Two senior engineers disagree on whether to standardize deployments. The discussion has stalled delivery for a week. Facilitate a decision.",
      "Surfaces constraints, time-boxes evidence gathering, assigns a decider, and records revisit criteria.",
    ],
    [
      "Hiring with a gap",
      "You can hire once. The team needs better incident response and also needs a future technical lead. Write the hiring brief and scorecard.",
      "Identifies the most urgent gap, builds measurable criteria, and calibrates interviewers on evidence.",
    ],
    [
      "A missed commitment",
      "A dependency arrived late and a promised launch slipped. Product asks for a new date today. Prepare your response.",
      "Communicates impact, separates facts from uncertainty, and offers options with an explicit confidence check.",
    ],
    [
      "Invisible work",
      "One engineer quietly handles nearly every onboarding question. Their feature output has fallen. How do you assess and redistribute the work?",
      "Counts mentoring as work, checks the engineer’s preferences, and builds shared ownership.",
    ],
    [
      "A migration with no sponsor",
      "A platform migration promises simpler operations but product teams see only adoption cost. Secure a testable first commitment.",
      "Frames the benefit in adopter terms, funds migration effort, and agrees on a pilot exit criterion.",
    ],
    [
      "The quiet retrospective",
      "The same two voices dominate retros. Three engineers privately mention release pressure. Design the next retro and its follow-up.",
      "Offers safe input channels, protects confidentiality, and assigns one measurable improvement.",
    ],
    [
      "Budget reduction",
      "Your infrastructure budget drops 15 percent while the availability target stays fixed. Decide where the team investigates first.",
      "Measures cost by workload, protects critical paths, and defines rollback and customer-impact thresholds.",
    ],
  ],
  coding: [
    [
      "Distinct deployment suffix",
      "Given two build identifiers, return the shortest contiguous substring of the first that never occurs in the second. Break ties by earliest index.",
      "Handles identical inputs and empty strings, tests ties, and states substring comparison cost.",
      "problems/airbnb-shortest-uncommon-substring",
    ],
    [
      "Lowest shared owner",
      "Given an ownership tree of teams and two team names, return the closest team that owns both, where a team counts as owning itself. Report clearly when either name is absent.",
      "Handles an ancestor query and a missing name, states the traversal order, and gives time and auxiliary space costs.",
    ],
    [
      "Concurrent builds",
      "Each build emits Q, R, and D in order. An interleaved log lacks build IDs. Return the smallest number of simultaneous build slots needed, or reject an impossible log.",
      "Tracks counts at each stage, rejects impossible prefixes or unfinished builds, and tests overlap.",
      "problems/cerebras-minimum-number-of-frogs-croaking",
    ],
    [
      "Maintenance union",
      "Combine overlapping half-open maintenance windows and report total downtime. Input order is arbitrary.",
      "Defines touching intervals, handles duplicates, and explains sorting complexity.",
    ],
    [
      "The quietest shard",
      "Partition a sequence of positive request counts into at most k contiguous shards to minimize the largest shard total.",
      "Bounds the answer, proves a feasibility check, and tests k equal to one.",
    ],
    [
      "Cyclic prerequisites",
      "Given tasks and directed prerequisites, return a valid execution order or a concrete dependency cycle.",
      "Includes isolated nodes and disconnected cycles and verifies the reported cycle.",
    ],
    [
      "Bounded event deduplication",
      "For timestamp-ordered events, suppress an ID seen in the preceding sixty seconds. Suppressed arrivals also count as sightings.",
      "Specifies the boundary and expires stale sightings without deleting newer ones.",
    ],
    [
      "Merge audit streams",
      "Merge k timestamp-sorted iterators lazily. Break timestamp ties by stream index and preserve order within streams.",
      "Uses bounded memory and handles empty iterators and repeated timestamps.",
    ],
    [
      "Minimum repair window",
      "Find the shortest contiguous sequence of log entries containing all required error codes with their required multiplicities.",
      "Tracks repeated requirements, shrinks the window correctly, and defines no-match behavior.",
    ],
    [
      "Replica reachability",
      "A grid marks healthy and unavailable zones. Return the shortest four-direction path between two healthy coordinates.",
      "Tracks visited cells and predecessors and handles unreachable and identical endpoints.",
    ],
    [
      "Fair retry order",
      "Given job IDs and a cooldown of k slots between identical IDs, construct a minimum-length schedule allowing idle slots.",
      "Respects cooldown after idle periods and demonstrates why the schedule is minimal.",
    ],
    [
      "Streaming latency median",
      "Maintain the median of a stream of integer latencies after every insert. For even counts return the average of the two middle observations.",
      "States balancing invariants, handles duplicates, and justifies update and query costs.",
    ],
  ],
  sql: [
    [
      "Headcount rollup",
      "Using staff(id, manager_id), return every manager with the total number of people beneath them at any depth. Rows with a missing manager are roots, and bad data may contain a loop.",
      "Uses a recursive traversal, counts each person once, and stops on a cycle.",
    ],
    [
      "Median time to resolve",
      "Given tickets(id, team, opened_at, closed_at), report each team’s median hours to resolve. Ignore tickets that are still open, and average the two middle values for an even count.",
      "Excludes open tickets, averages the middle pair for even counts, and states the result for a team with no closed tickets.",
    ],
    [
      "Coupon income",
      "Using holdings(account, bond, principal) and bonds(id, annual_rate), report annual coupon income per account for bonds yielding above 3 percent.",
      "States rate units, uses strict threshold, and preserves decimal precision.",
      "problems/wellsfargo-bond-interest-summary",
    ],
    [
      "First successful deployment",
      "Given deploys(id, service, finished_at, status), return the first success per service and its immediately preceding deployment status.",
      "Computes predecessor before filtering and uses id to resolve timestamp ties.",
    ],
    [
      "Seven-day error ratio",
      "Given daily(service, day, requests, errors), calculate a trailing seven-calendar-day error ratio across days with missing observations.",
      "Weights by requests and explains missing days and zero denominators.",
    ],
    [
      "Overlapping subscriptions",
      "For plans(account, start_at, end_at), find accounts with overlapping half-open periods. Null end means still active.",
      "Handles nested intervals, avoids self-pairs, and distinguishes overlap from adjacency.",
    ],
    [
      "Retention cohort",
      "Using events(user_id, at, kind), calculate day-seven return rate by UTC signup date, counting distinct users.",
      "Defines cohort eligibility, handles duplicate events, and excludes incomplete observation windows.",
    ],
    [
      "Reconcile two ledgers",
      "Compare billing(id, amount) with settlements(id, amount). Return missing IDs and unequal amounts in either direction.",
      "Includes records unique to both sides and states assumptions about null amounts and key uniqueness.",
    ],
    [
      "Longest green streak",
      "Given one check result per service per UTC date, return the longest streak of consecutive passing calendar days for each service.",
      "Breaks streaks at missing days and failures and handles services with no passing day.",
    ],
    [
      "Concurrent incidents",
      "For incidents(id, opened, resolved), determine maximum simultaneous incidents before a given cutoff. Null resolution means still open.",
      "Orders simultaneous boundaries consistently, clips open incidents, and avoids duplicate counts.",
    ],
    [
      "Top spending teams",
      "Given costs(team, month, amount), return the three highest distinct monthly totals and every team tied at those totals.",
      "Aggregates before ranking, partitions by month, and includes ties at the cutoff.",
    ],
    [
      "The latest device state",
      "Given changes(device, field, value, at, seq), reconstruct each field as of a cutoff. A null value represents an explicit clear.",
      "Orders by time and sequence, filters before ranking, and retains explicit null values.",
    ],
  ],
  "system-design": [
    [
      "Short links for tickets",
      "Design expiring short links for support tickets. A revoked link must stop redirecting within one minute.",
      "Balances cache TTL against revocation, sizes keys, and handles missing destinations.",
      "system-design/url-shortening-service",
    ],
    [
      "Notification preferences",
      "Design delivery for email and in-app alerts with per-user quiet hours. A retry must respect a recently changed preference.",
      "Separates durable intent from delivery and defines when preferences are evaluated.",
      "system-design/event-driven-notification-system",
    ],
    [
      "Nearby couriers",
      "Design a service that offers a delivery to the nearest available couriers. Locations update every few seconds, and one courier must never accept two deliveries.",
      "Chooses a spatial index, bounds location update load, and makes claiming a courier atomic.",
    ],
    [
      "Artifacts near developers",
      "Design a build artifact service serving large immutable files to teams on three continents.",
      "Separates metadata from blobs, protects private artifacts, and models cold-cache transfer cost.",
    ],
    [
      "Telemetry under overload",
      "Design ingestion for bursty device measurements. Operators need recent trends and must see when data was dropped.",
      "Quantifies ingestion, bounds buffers, and makes sampling or loss observable.",
    ],
    [
      "Rules at the edge",
      "Design distribution of feature flags to intermittently connected clients. A bad update must be reversible.",
      "Versions snapshots, defines safe defaults, and monitors adoption of rollback.",
    ],
    [
      "Reliable webhooks",
      "Design event delivery to customer endpoints that can be down for hours. Customers need replay after recovery.",
      "Specifies retry scheduling, tenant fairness, deduplication, and replay bounds.",
    ],
    [
      "Search permissions",
      "Design search across internal documents. A user removed from a team must quickly lose access to indexed content.",
      "Identifies stale authorization risks, enforces access at read time, and measures revocation delay.",
    ],
    [
      "Reservation expiry",
      "Design a limited-seat reservation service where holds expire after five minutes and payment can arrive late.",
      "Defines hold ownership, atomic transitions, expiry races, and compensation.",
    ],
    [
      "Fleet configuration",
      "Distribute configuration to ten thousand agents that reconnect in bursts. Operators need per-version rollout visibility.",
      "Addresses reconnect load, rollout cohorts, validation, and recovery from a bad configuration.",
    ],
    [
      "Customer usage meters",
      "Design daily usage totals for invoicing. Input events arrive out of order and may be duplicated.",
      "Defines event identity, accounting windows, correction policy, and reconciliation.",
    ],
    [
      "Regional failover",
      "Design failover for a write-heavy account service. The business accepts five minutes of data loss and one hour of downtime.",
      "Connects replication and recovery choices to both objectives and describes a restore drill.",
    ],
  ],
  "low-level-design": [
    [
      "A safe file walker",
      "Design a file traversal API with optional symbolic-link following. Callers need deterministic output and bounded traversal.",
      "Models traversal policy explicitly, detects cycles, and reports partial read failures.",
      "low-level-design/filesystem-search-with-symlink-safety",
    ],
    [
      "Eviction without coupling",
      "Design a fixed-size cache whose eviction policy can change between LRU and FIFO.",
      "Preserves cache-policy invariants, specifies update semantics, and tests replacement.",
      "low-level-design/extensible-cache-eviction-policies",
    ],
    [
      "Parking allocation",
      "Design a parking garage model with motorcycle, car and van spaces, where a van may use three adjacent compact spaces. Support entry, exit and fee calculation from elapsed time.",
      "Separates layout from tickets, allocates each space at most once, and tests a van that needs adjacent spaces.",
    ],
    [
      "Notification channels",
      "Define an API for email and SMS delivery supporting retryable and permanent outcomes.",
      "Encodes outcome types, isolates provider adapters, and tests retry classification.",
    ],
    [
      "A clock for leases",
      "Design an in-process lease manager with acquisition, renewal, and expiry. A stale holder must not release a newer lease.",
      "Uses ownership tokens, an injectable clock, and expiration boundary tests.",
    ],
    [
      "Reversible commands",
      "Design undo and redo for a text editor with grouped edits and redo invalidation after a new edit.",
      "Defines command state, group atomicity, and failure behavior.",
    ],
    [
      "Policy evaluation",
      "Design a rule evaluator with allow, deny, and abstain outcomes. Callers need explanations of the winning decision.",
      "Defines precedence, preserves rule identity, and tests conflicting rules.",
    ],
    [
      "Chunked downloads",
      "Model a resumable download with cancellation, checksums, and storage that may run out of space.",
      "Separates transfer state from persistence, verifies chunks, and models terminal states.",
    ],
    [
      "Fair resource pool",
      "Design a connection pool API supporting timeouts, checkout, and return. Clients may cancel while waiting.",
      "Protects capacity invariants, handles cancellation races, and specifies shutdown.",
    ],
    [
      "Composable discounts",
      "Model discounts that can stack, exclude each other, or have a maximum value. Explain how you select a valid combination.",
      "Defines deterministic precedence and rounding and tests a conflicting pair.",
    ],
    [
      "Immutable revisions",
      "Design a document revision API supporting historical reads and optimistic writes from two editors.",
      "Defines version tokens, conflict outcomes, and immutable revision storage.",
    ],
    [
      "Streaming parser",
      "Design an incremental parser for newline-delimited records. Records can span chunks and malformed input must be reported.",
      "Models buffering, limits maximum record size, and defines recovery and end-of-input behavior.",
    ],
  ],
  "ai-coding": [
    [
      "Errors that vanish",
      "A generated change wraps a payment lookup in a try block that returns an empty result on any failure, so outages look like missing records. Write the test that exposes it and direct a revision.",
      "Separates not-found from failure, tests a forced dependency error, and keeps the error visible to callers and logs.",
    ],
    [
      "An option that does nothing",
      "An assistant sets a timeout option that the installed version of an HTTP client ignores, so slow calls still hang. Show how you verify the call against the version in use and test it.",
      "Checks documentation and behavior for the pinned version, uses a deliberately slow local server, and rejects unverified claims.",
    ],
    [
      "Partial workflow creation",
      "A generated client creates a parent ticket and five children. It times out after child three. Plan a safe resume.",
      "Tests partial completion, identifies stable child identities, and verifies a second run.",
      "project-coding/amazon-repair-workflow-issues",
    ],
    [
      "Timezone surprise",
      "A generated reminder fires twice when local clocks move backward. Give the assistant a precise product contract and failing fixtures.",
      "Specifies ambiguous local times and uses reproducible timezone fixtures.",
    ],
    [
      "A misleading benchmark",
      "An assistant claims a parser is twice as fast. Its benchmark repeatedly parses the same warmed input. Design a representative performance comparison.",
      "Controls inputs, separates warmup, measures variance, and checks correctness before timing.",
    ],
    [
      "A leaky migration",
      "A suggested schema migration makes an optional field mandatory before old writers stop sending null. Design a compatible rollout.",
      "Checks old and new clients, proposes staged migration, and verifies backfill completion.",
    ],
    [
      "Review a CSV import",
      "Generated code splits input on commas and newlines. Ask for a fix that handles quoted fields, malformed rows, and large files.",
      "Includes embedded newline and escaped quote fixtures, bounds memory, and defines error reporting.",
    ],
    [
      "Prove a pagination fix",
      "An assistant replaced offset pagination with a timestamp cursor. Records sharing a timestamp now disappear. Direct a minimal repair.",
      "Builds a tie fixture, uses stable compound ordering, and tests consecutive pages.",
    ],
    [
      "A flaky clock test",
      "A generated timeout test sleeps for one second and sometimes fails on CI. Guide a deterministic replacement.",
      "Controls the clock and scheduler, covers the boundary, and keeps one integration check.",
    ],
    [
      "Unbounded parallelism",
      "A generated importer starts one request per row. At ten thousand rows the downstream API throttles it. Specify the patch and checks.",
      "Bounds concurrency, respects retry delay, and tests ordering and partial failure.",
    ],
    [
      "Logs with sensitive fields",
      "A generated logging change serializes an entire request. Design tests and a revision that preserve debugging context.",
      "Uses an allowlist, verifies nested sensitive fields stay out, and preserves correlation identifiers.",
    ],
    [
      "Incomplete cancellation",
      "A generated search component can show a stale result after a newer request completes. Reproduce the race and propose a patch.",
      "Controls response order, verifies the latest request wins, and handles teardown.",
    ],
  ],
};

const expectations = {
  "engineering-management": [
    "You are a first-time lead. Role-play the opening conversation, ask one clarifying question, and agree on a next step within your authority.",
    "You manage one team. Present a two-week intervention, name decision owners, and define evidence that would change your approach.",
    "You manage several teams with competing incentives. Negotiate the trade-off, explain escalation thresholds, and define a thirty-day outcome review.",
  ],
  coding: [
    "Work through a small example by hand, implement a clear baseline, and test one boundary case.",
    "Implement your solution, give a counterexample to a tempting shortcut, and derive time and auxiliary space costs.",
    "Prove your invariant, identify the limiting resource at ten million input elements, and adapt the algorithm or explain a lower bound.",
  ],
  sql: [
    "Write the query, construct a three-row example, and predict the result before running it.",
    "Write the query and test it against duplicate values, ties, or missing data. State the schema constraints you rely on.",
    "Show the query and expected plan for a billion-row input. Select an index or partition strategy, then explain how to validate it under skew.",
  ],
  "system-design": [
    "Sketch the smallest working deployment, trace one request, and show what the caller sees when a dependency fails.",
    "State an expected traffic profile, size the bottleneck, and walk through one failure and its recovery.",
    "Model a regional failure during a tenfold traffic spike. Quantify acceptable loss and recovery time, and identify the signal that triggers rollback.",
  ],
  "low-level-design": [
    "Write public method signatures and trace one successful use and one invalid input.",
    "Sketch interfaces and a minimal implementation, state the core invariant, and test a state transition that could violate it.",
    "Show a safe evolution of the API with existing callers. Identify concurrency or reentrancy hazards and test a failure interleaving.",
  ],
  "ai-coding": [
    "Write the instruction and a minimal failing example. Inspect the proposed patch and verify one accepted and one rejected input.",
    "Draft a bounded implementation request, write independent regression checks, and identify an assistant change you would reject in review.",
    "Define an evaluation set that the assistant never sees, include an operational failure, and set release and rollback criteria.",
  ],
};

export function kebab(t) {
  return String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function questions(slug, level) {
  const tier = levels.indexOf(level);
  if (!Object.hasOwn(bank, slug) || tier < 0)
    throw new RangeError("Unknown interview track or level");
  const existing = bank[slug].map(([title, scenario, rubric, related]) => ({
    id: kebab(title),
    title,
    prompt: scenario + " " + expectations[slug][tier],
    rubric,
    ...(related ? { source: "https://www.fastprep.io/" + related } : {}),
  }));
  const extra = (practiceCases[slug] ?? []).map(({ id, title, prompt, rubric }) => ({
    id, title, prompt: prompt + " " + expectations[slug][tier], rubric,
  }));
  return [...existing, ...extra];
}

export const levelSummaries = Object.freeze({
  Junior: "Solid fundamentals: a clear baseline, one worked example and a tested edge case.",
  "Mid-level": "Own the solution end to end: compare options, defend the choice and test the risky case.",
  Senior: "Lead under ambiguity: name the deciding assumption, plan for scale and failure, and set review criteria.",
});

const MID_NOTE = "This answer is pitched at about the Mid-level bar.";

// One sentence per track and level, shown with a model answer.
const answerLevelNotes = {
  "engineering-management": {
    Junior: MID_NOTE + " At Junior level, role-play the opening and agree one next step within your authority.",
    "Mid-level": MID_NOTE,
    Senior: MID_NOTE + " At Senior level, add escalation thresholds and a thirty-day outcome review across teams.",
  },
  coding: {
    Junior: MID_NOTE + " At Junior level, a hand-worked example, a clear baseline and one boundary test are enough.",
    "Mid-level": MID_NOTE,
    Senior: MID_NOTE + " At Senior level, add an invariant proof and the limiting resource at ten million elements.",
  },
  sql: {
    Junior: MID_NOTE + " At Junior level, a correct query and a three-row example predicted by hand are enough.",
    "Mid-level": MID_NOTE,
    Senior: MID_NOTE + " At Senior level, add an index or partition plan for a billion rows and a skew check.",
  },
  "system-design": {
    Junior: MID_NOTE + " At Junior level, a minimal deployment and one traced request with a failed dependency are enough.",
    "Mid-level": MID_NOTE,
    Senior: MID_NOTE + " At Senior level, add a regional failure in a tenfold spike, with loss, recovery time and a rollback signal.",
  },
  "low-level-design": {
    Junior: MID_NOTE + " At Junior level, method signatures and traces of one valid and one invalid use are enough.",
    "Mid-level": MID_NOTE,
    Senior: MID_NOTE + " At Senior level, add safe API evolution for existing callers and a failure interleaving test.",
  },
  "ai-coding": {
    Junior: MID_NOTE + " At Junior level, a clear instruction and checking one accepted and one rejected input are enough.",
    "Mid-level": MID_NOTE,
    Senior: MID_NOTE + " At Senior level, add a held-out evaluation set, an operational failure and rollback criteria.",
  },
};

// Model answers for bank rows, keyed by track and row id (kebab of the title).
const bankAnswers = {
  "engineering-management": {
    "the-release-nobody-owns": [
      "I would bring both teams and the marketing lead together and name one launch decision owner, the mobile lead, with the release manager as backup. That owner makes the go or no-go call and decides who pulls the rollback. I would write the rollback signal down now, for example crash-free sessions below an agreed percentage in the first hour, so nobody argues about it live.",
      "Before launch we rehearse the rollback on a staging build and time it, and I confirm the store release can be halted. Afterwards I check that the signal fired in the rehearsal and that the rollback finished inside the agreed time. If the rehearsal fails or runs past the marketing window, I would ask for a staged rollout or a later date rather than launch blind.",
    ],
    "feedback-after-an-outage": [
      "I would hold it in private, soon after the incident review, and open with what I saw: the verification step was skipped and the alert fired twenty minutes later. I would say I assume they meant well, then ask what made the step hard in the moment. I would listen for unclear documentation, time pressure or a missing safeguard before saying anything about expectations.",
      "Next I would offer a supported rollout, with them driving and a peer alongside, and fix the checklist or tooling gap they described. Success looks like them choosing to deploy again within two weeks and following the step unprompted. If the cause turns out to be a process flaw rather than a habit, I would change the process and treat the feedback as closed.",
    ],
    "the-interrupt-queue": [
      "I would measure first. Two days per engineer each week is forty percent of capacity, so I would show product the tickets behind it, split into customer-blocking issues and routine questions. Then I would propose a rotating triage owner who takes every support request for a week, so the rest of the team protects planned work. The roadmap shrinks by the capacity we agree to reserve.",
      "We run it for a month and track time to first response on urgent tickets, interrupts per engineer and roadmap items finished. If urgent customers wait longer, I would widen the rotation or add a documented escalation path. If routine questions dominate, I would invest in documentation or self-service and review the reserved share with product afterwards.",
    ],
    "promotion-evidence": [
      "I would open with the level criteria for the next role and map the migration against them. Delivering it shows real technical leadership. I would then share specific peer evidence, such as two design decisions made in a private thread that others had to reconstruct, and ask how they see it. I would be clear that promotion is not decided in this conversation.",
      "We would agree on growth opportunities anyone could observe: write decision records for the next two design choices, run one design review open to the wider team, and collect peer feedback after the next project. I would review progress in six weeks. If those signals appear, I would support the promotion case. If the criteria change, I would say so as soon as I know.",
    ],
    "an-inherited-pager": [
      "I would not accept the pager on handover day. I would agree written acceptance criteria with the departing team: a runbook covering the three alerts, each alert either actionable or removed, dashboards linked and an escalation contact. Until we pass, the departing team keeps primary on-call and my engineers shadow, with one named person on each side owning the transition.",
      "After two weeks of shadowing, my team takes primary with the previous team as secondary, and we review every page. Evidence it worked is fewer non-actionable pages and the on-call engineer resolving incidents from the runbook alone. If the alerts stay noisy or the runbook proves wrong, I would extend the transition rather than cut the departing team’s coverage early.",
    ],
    "a-divided-design-review": [
      "I would meet each engineer separately, then together, and ask each to state the constraints the other option must meet, such as rollback time and team effort. I would time-box evidence gathering to one week, with a small spike or a comparison of last quarter’s deployment failures. Then I would name the decider before the next review, so the group knows a decision will be made.",
      "At the review the decider chooses, and I record the decision, the evidence and the conditions for revisiting it, for example if deployment failures exceed an agreed rate. Success is delivery resuming within a week and the losing side committing to the outcome. If new evidence breaks a stated constraint, we reopen the decision under those written criteria.",
    ],
    "hiring-with-a-gap": [
      "I would hire for incident response, because that gap costs the team now and a technical lead can be grown from within or hired later. The brief would describe our real on-call problems, and the scorecard would measure specific skills: diagnosing a failing system, communicating during an incident and making rollback calls. Each criterion would have a defined strong and weak signal.",
      "Before interviews begin I would calibrate interviewers on the scorecard with a sample answer, so they score evidence rather than impressions. Success is a hire whose first on-call shadowing goes well and who improves the team’s response times within a quarter. If no candidates meet the incident bar, I would revisit the brief or consider developing someone internally instead.",
    ],
    "a-missed-commitment": [
      "I would respond today with what I know: the dependency arrived late, the launch is blocked on testing it, and customers see nothing yet. I would separate facts from estimates, say what I do not yet know and avoid inventing a date. Then I would offer options, such as a reduced launch scope or a full launch later, each with a confidence level and the assumption it rests on.",
      "I would commit to a firm date only after the team has validated the integration, and promise an update at a set time tomorrow. I would check my confidence by asking the engineers what could still go wrong. If the integration test fails again, I would move to the reduced scope option and tell product before they hear it elsewhere.",
    ],
    "invisible-work": [
      "I would first ask the engineer how they feel about the onboarding load and whether they want to keep it, and I would acknowledge that the mentoring is real work I had not counted. Then I would measure it, for instance questions answered and hours spent each week, and compare it with their feature expectations so their review reflects both.",
      "To share the work, I would turn the top recurring questions into onboarding documentation, rotate a buddy for each new joiner and give the engineer a named mentoring goal if they want one. Success is their feature output recovering while new joiners still get answers within a day. If they would rather return to feature work, I would adjust their goals instead of keeping the load.",
    ],
    "a-migration-with-no-sponsor": [
      "I would stop pitching simpler operations and describe the benefit in the adopter’s terms: fewer pages for their on-call, faster deploys and one less upgrade a year. I would pick one product team with a real pain and fund the migration effort from the platform side, so adoption costs them only review time. The platform director would sponsor the pilot publicly.",
      "We would agree a pilot exit criterion up front, for example the team’s deploy time falls by a set amount and no more than one incident occurs during cutover, reviewed after six weeks. If the criterion is met, I take the numbers to the other teams as evidence. If it is not, we stop or change the approach and say why.",
    ],
    "the-quiet-retrospective": [
      "I would collect input before the retro through an anonymous form and short one-to-ones, since three people have already mentioned release pressure privately. In the session I would use a silent writing step and share themes without attribution, and I would tell the team how the input will be used. I would not reveal who raised which concern.",
      "From the themes we choose one improvement with an owner, such as limiting release scope in the week of a deadline, and a measurable check: late-night deploys or pressure comments in the next survey. I would review it at the following retro. If the quiet engineers still say little, I would change the format again or follow up one-to-one.",
    ],
    "budget-reduction": [
      "I would start by attributing the infrastructure bill to workloads and owners, then rank them by cost against the availability each one provides. A fifteen percent cut probably comes from idle or oversized capacity, so I would investigate that first and protect the critical user-facing paths. Each change gets an owner and an estimated saving.",
      "Before changing anything I would set thresholds, for example roll back if error rate or latency exceeds agreed limits for ten minutes, and alert on them. I would apply savings gradually, starting with non-production environments, and review the monthly bill against the target. If a saving threatens the availability target, I would take that trade-off to leadership instead of absorbing it.",
    ],
  },
};

// Model answers for spoken rounds, keyed by track and round id.
const oralAnswers = {
  "engineering-management": {
    "oral-strategy": {
      answer: [
        "“Our platform team proposed moving several internal services to a shared Kubernetes cluster. The design would reduce maintenance, but the same two engineers owned a time-sensitive access-control remediation. I compared the expected on-call savings with the migration effort, the remediation deadline, and the risk of splitting the team’s attention.”",
        "“I deferred the migration, agreed to fund a small pilot after remediation, and wrote down the evidence we’d need to proceed. The remediation closed on time. The pilot then gave us actual upgrade and rollback timings before we committed the other teams.”",
        "Use this structure with your own experience. State the benefit, the competing priority, your decision, the outcome, and what would reopen it.",
      ],
      followUp: [
        "“I’d revisit it if the current clusters consumed more than one engineer-day a week of recurring maintenance for a month, or if an upcoming support deadline put them at risk. Before committing, I’d ask the pilot owner to demonstrate a successful rollback and confirm that the migration would fit the team’s capacity.”",
        "Use this structure with your own experience. State the benefit, the competing priority, your decision, the outcome, and what would reopen it.",
      ],
      examples: [
        "A cluster migration would simplify operations, but the team also has a security remediation deadline.",
        "An internal developer portal could speed up onboarding, but teams disagree on which workflows to standardize.",
        "A second region could improve recovery, but the team has yet to measure restore time in the current region.",
      ],
    },
  },
};

export function practiceAnswer(track, id) {
  return practiceCases[track]?.find(item => item.id === id)?.answer;
}

// Original interviewer questions and follow-ups grouped by track.
const oralRounds = {
  "coding": [
    [
      "Window counts",
      "When can a sliding window replace a nested scan?",
      "Give an input where shrinking the window greedily loses the answer.",
      "Distinguishes monotonic state from arbitrary signed sums."
    ],
    [
      "Cache eviction",
      "Which operations must an LRU cache support efficiently?",
      "What changes if frequency breaks ties before recency?",
      "Separates lookup, ordering and bookkeeping costs."
    ],
    [
      "Versioned arrays",
      "How can a client read an older array value without copying every snapshot?",
      "What if one index receives almost every write?",
      "Tracks per-index history and compares read and write costs."
    ],
    [
      "Linked cycles",
      "How could two pointers detect a cycle using constant memory?",
      "Why does resetting one pointer help locate the entry?",
      "Reasons about distance and meeting points."
    ],
    [
      "Interval boundaries",
      "When do two booking intervals overlap?",
      "How does your answer change if a booking may start when another ends?",
      "States the boundary convention and tests equality."
    ],
    [
      "Prefix searches",
      "How would you count matching prefixes in sorted words?",
      "What determines the upper boundary when words contain arbitrary characters?",
      "Explains ordering assumptions and avoids an unsafe sentinel."
    ],
    [
      "Top-k ties",
      "When would you choose a heap over sorting all frequency counts?",
      "How would a secondary ordering affect which item gets evicted?",
      "Explains heap size, ordering and ties."
    ],
    [
      "Connected components",
      "How can you tell whether a connected component is complete?",
      "Which part of that argument breaks with duplicate edges?",
      "Connects vertex and distinct edge counts."
    ],
    [
      "Graph traversal",
      "When does breadth-first search find the cheapest route?",
      "What changes when one edge costs zero?",
      "Distinguishes hop count from weighted cost."
    ],
    [
      "Binary search",
      "Which property lets you discard half the search space?",
      "How would you find the first matching value among duplicates?",
      "States a monotone predicate and stopping condition."
    ],
    [
      "Stream processing",
      "How would you sample a record from a stream of unknown size?",
      "How can you show each record has equal probability?",
      "Explains replacement probability."
    ],
    [
      "Prefix sums",
      "When would you precompute running totals?",
      "What if point updates become frequent?",
      "Balances query and update costs."
    ]
  ],
  "sql": [
    [
      "Counting people",
      "What is the difference between counting orders and counting paying customers?",
      "What happens when you join an order to three line items?",
      "Defines grain before aggregation."
    ],
    [
      "Tied ranks",
      "When do rank and dense rank give different results?",
      "Who appears in the top two ranks for scores 9, 9 and 8?",
      "Works through ties explicitly."
    ],
    [
      "Missing events",
      "How would you identify customers who never completed checkout?",
      "What happens if the exclusion set contains NULL?",
      "Explains anti-join and null semantics."
    ],
    [
      "Running balances",
      "Which ordering makes a running balance reproducible?",
      "What if two transactions share the same timestamp?",
      "Uses a stable tie-breaker and explicit window frame."
    ],
    [
      "Retention cohorts",
      "How would you define week-one retention?",
      "How do you treat customers whose first week has not ended?",
      "Defines denominator, time boundary and observation window."
    ],
    [
      "Latest status",
      "How would you choose the latest status for each shipment?",
      "What if an old event arrives after the latest status?",
      "Separates event time from ingestion time."
    ],
    [
      "Weighted averages",
      "Why can averaging daily conversion rates distort monthly conversion?",
      "Construct two days where the unweighted result is misleading.",
      "Recomputes the ratio from totals."
    ],
    [
      "Index selection",
      "Which columns matter in an index for a tenant and time-range query?",
      "How would a single very large tenant affect the plan?",
      "Relates selectivity and observed plan to data distribution."
    ],
    [
      "Transaction isolation",
      "How could two reads in one transaction disagree?",
      "Which guarantee would make a monthly report reproducible?",
      "Distinguishes snapshots and statement visibility."
    ],
    [
      "Session windows",
      "What event gap should start a new visit?",
      "How would you handle two events at exactly the cutoff?",
      "Defines ordering and interval boundaries."
    ],
    [
      "Join semantics",
      "How can a WHERE clause change a left join?",
      "Which rows disappear when a right-side predicate filters NULL?",
      "Explains unmatched rows."
    ],
    [
      "Data correction",
      "How would you backfill a metric after correcting duplicate records?",
      "How could you make rerunning the backfill safe?",
      "Uses deterministic keys and reconciliation."
    ]
  ],
  "system-design": [
    [
      "Webhook delivery",
      "When can a producer safely acknowledge an accepted webhook?",
      "How does a consumer recognize a delivery repeated after a timeout?",
      "Distinguishes durable acceptance and idempotent consumption."
    ],
    [
      "Booking inventory",
      "What invariant prevents two buyers from taking the final seat?",
      "What happens when payment succeeds just after a hold expires?",
      "Defines ownership, atomic transitions and compensation."
    ],
    [
      "Feed fan-out",
      "When is a feed cheaper to assemble on read?",
      "What changes when one author has ten million followers?",
      "Connects skew, fan-out and freshness."
    ],
    [
      "Hot keys",
      "Why can a distributed cache overload even when total capacity looks healthy?",
      "How would you tell a hot key from a cold-cache restart?",
      "Uses per-key or shard traffic and hit-rate evidence."
    ],
    [
      "Pagination",
      "Why can offset pagination skip records in a changing feed?",
      "What does a stable cursor need besides a timestamp?",
      "Uses stable ordering and explicit consistency semantics."
    ],
    [
      "Backpressure",
      "How should a queue consumer react when its dependency slows down?",
      "Which signal distinguishes absorbing a burst from falling permanently behind?",
      "Uses queue age, drain rate and bounded concurrency."
    ],
    [
      "Regional recovery",
      "What determines whether a service can fail over safely?",
      "What state would you reconcile before allowing writes again?",
      "States recovery targets and ownership of writes."
    ],
    [
      "Rate limits",
      "Where would you enforce limits shared by multiple API servers?",
      "What happens if the shared counter becomes unavailable?",
      "Explains accuracy, availability and failure policy."
    ],
    [
      "Blob storage",
      "How should a service expose large user uploads?",
      "What if storage succeeds and the metadata commit fails?",
      "Reconciles orphaned objects."
    ],
    [
      "Search indexing",
      "How fresh must a search index be after an edit?",
      "How can a delayed update resurrect a deleted item?",
      "Uses versions and tombstones."
    ],
    [
      "Capacity planning",
      "Which traffic number determines peak write capacity?",
      "How would a burst affect the queue drain time?",
      "Relates arrival and service rates."
    ],
    [
      "Schema migrations",
      "How would two service versions share a changing schema?",
      "When can you remove the old column safely?",
      "Explains compatibility and observable cutover."
    ]
  ],
  "low-level-design": [
    [
      "Reservation states",
      "What operations should a ticket hold expose?",
      "Which transition must be atomic when confirmation races expiry?",
      "Defines valid transitions and concurrent outcomes."
    ],
    [
      "Pricing rules",
      "How would you let clients combine pricing rules?",
      "How do you express two discounts that cannot both apply?",
      "Makes rule ordering and conflicts explicit."
    ],
    [
      "Notification fan-out",
      "Which interface separates delivery from subscription tracking?",
      "Can a subscriber unsubscribe during delivery?",
      "Defines iteration and ownership semantics."
    ],
    [
      "Undo history",
      "What must an undoable command record?",
      "What happens to redo history after a new command?",
      "Explains reversible state and history boundaries."
    ],
    [
      "Resource ownership",
      "Who closes a resource borrowed by a component?",
      "How would a test catch a double close after initialization fails?",
      "Defines ownership across exceptional paths."
    ],
    [
      "Payment retries",
      "How should a payment interface represent an unknown result?",
      "How would callers retry safely after a timeout?",
      "Separates uncertain outcome from definitive failure."
    ],
    [
      "Clock boundaries",
      "Why pass a clock to an expiring cache?",
      "What if the system clock moves backward?",
      "Separates elapsed time and wall time."
    ],
    [
      "Extensible dispatch",
      "When would you introduce a strategy interface for routing?",
      "Which behavior belongs in the caller when a strategy fails?",
      "Defines a narrow contract and fallback policy."
    ],
    [
      "Versioned interfaces",
      "How can an interface evolve without breaking callers?",
      "How would you test an older consumer?",
      "Defines compatibility contracts."
    ],
    [
      "Immutable state",
      "When should a value object be immutable?",
      "How would you prevent mutation through an exposed collection?",
      "Handles nested mutability."
    ],
    [
      "Batch operations",
      "How should a batch API describe partial success?",
      "What should retrying a single failed item do?",
      "Defines per-item outcomes."
    ],
    [
      "Scheduling",
      "How would you model dependencies between scheduled jobs?",
      "Who rejects a cycle introduced during an update?",
      "Protects graph invariants."
    ]
  ],
  "ai-coding": [
    [
      "Reproducing a bug",
      "What evidence would you give a coding assistant before asking for a fix?",
      "How do you prove its patch addresses the original failure?",
      "Uses a minimal case and an independent regression check."
    ],
    [
      "Confident explanations",
      "An assistant explains confidently why its fix works. How would you check the explanation?",
      "What would you do if the explanation and the failing test disagree?",
      "Prefers executed evidence to explanation and records what was checked."
    ],
    [
      "Sharing context safely",
      "What would you keep out of the context you give an assistant?",
      "How would you check an outgoing change for values that should not appear?",
      "Names data to withhold, substitutes redacted fixtures, and scans outgoing changes for leaked values."
    ],
    [
      "Notification repair",
      "How would you test a generated fix for duplicate notifications?",
      "Which test separates a duplicate event from two legitimate events?",
      "Defines event identity and delivery expectations."
    ],
    [
      "API compatibility",
      "What contract would you give an assistant repairing an existing API?",
      "Which consumer behavior might pass unit tests and still break?",
      "Pins observable behavior and exercises a real caller."
    ],
    [
      "Route selection",
      "How would you assess an assistant-generated consistent hashing change?",
      "What measurement would show excessive key movement?",
      "Compares assignment distributions before and after membership changes."
    ],
    [
      "Evaluation leakage",
      "Why keep examples out of the implementation prompt?",
      "What would convince you a passing score reflects memorization?",
      "Uses held-out cases and distribution shifts."
    ],
    [
      "Reconciliation",
      "Which invariants would you give an assistant reconciling two ledgers?",
      "How should it handle unmatched records that arrive tomorrow?",
      "Preserves totals and distinguishes pending from incorrect."
    ],
    [
      "Dependency changes",
      "What would make you reject a generated dependency upgrade?",
      "What fixture would detect a behavior change with identical types?",
      "Tests observable contracts."
    ],
    [
      "Test oracles",
      "How can you validate an implementation without copying its logic into the test?",
      "When is a slower reference implementation useful?",
      "Uses an independent oracle."
    ],
    [
      "Scope control",
      "How would you split a large assistant-generated refactor?",
      "Which checkpoint can you verify independently?",
      "Defines reversible increments."
    ],
    [
      "Flaky tests",
      "What evidence would you collect before accepting a generated timeout increase?",
      "How would you reproduce the timing issue deterministically?",
      "Controls clocks and scheduling."
    ]
  ],
  "engineering-management": [
    [
      "Feedback",
      "Tell me about difficult feedback you delivered. What did you actually say?",
      "What did the other person do next, and how did you follow up?",
      "Uses observed behavior and a specific follow-up."
    ],
    [
      "Delivery trade-offs",
      "Describe a commitment you renegotiated. Who needed to know first?",
      "Which option did you reject, and what evidence ruled it out?",
      "Explains constraints, alternatives and communication."
    ],
    [
      "Delegation",
      "Tell me about a decision you handed to another engineer.",
      "When did you step in or deliberately stay out?",
      "Defines authority and a concrete escalation boundary."
    ],
    [
      "Incident leadership",
      "Describe a difficult decision you made during an incident.",
      "What information available at the time would have changed your call?",
      "Separates contemporaneous evidence from hindsight."
    ],
    [
      "Developing people",
      "How did you help someone take on unfamiliar responsibility?",
      "How did you distinguish independent progress from your own involvement?",
      "Gives an observable growth signal."
    ],
    [
      "Conflict",
      "Tell me about two teams that disagreed on an implementation.",
      "How did you get commitment from the team whose proposal lost?",
      "Identifies decision rights and follow-through."
    ],
    [
      "Hiring",
      "Which evidence would you collect before opening a new role?",
      "What would change your mind about hiring versus developing someone internally?",
      "Connects the role to a specific capability gap."
    ],
    [
      "Prioritization",
      "Describe an initiative you stopped before it was complete.",
      "What did you tell the engineers who had invested in it?",
      "Explains opportunity cost and acknowledges the work."
    ],
    [
      "Career growth",
      "How have you scoped a stretch assignment for an engineer?",
      "What evidence showed the scope was appropriate?",
      "Defines ownership and support."
    ],
    [
      "Team health",
      "How would you detect burnout before someone resigns?",
      "What would you change if the team distrusts surveys?",
      "Uses qualitative evidence and sustainable workload."
    ],
    [
      "Onboarding",
      "Describe how you shortened time to independent ownership.",
      "Which signal distinguished familiarity from readiness?",
      "Measures independent execution."
    ],
    [
      "Strategy",
      "When have you declined a technically sound investment?",
      "What would justify revisiting that decision?",
      "Links opportunity cost to explicit criteria."
    ]
  ]
};

export function discussionRounds(track) {
  if (!Object.hasOwn(oralRounds, track))
    throw new RangeError("Unknown interview track");
  return oralRounds[track].map(([title, opening, followUp, rubric]) => ({
    id: oralId(title),
    title,
    opening,
    followUp,
    rubric,
  }));
}

function oralId(title) {
  return "oral-" + kebab(title);
}

function own(map, key) {
  return typeof key === "string" && map && Object.hasOwn(map, key) ? map[key] : undefined;
}

function roundByTitle(track, title) {
  if (typeof title !== "string" || !Object.hasOwn(oralRounds, track)) return undefined;
  const row = oralRounds[track].find(([name]) => name === title);
  return row ? oralId(row[0]) : undefined;
}

// Round ids for a session item: the stored round id, then (for sessions saved
// before ids existed, or after a rename) the exact discussion title in the track.
function roundIdsFor(track, question) {
  const ids = [];
  if (typeof question.roundId === "string") ids.push(question.roundId);
  let byTitle;
  if (question.kind === "Discussion") byTitle = roundByTitle(track, question.title);
  else if (question.kind === "Follow-up" && typeof question.title === "string"
      && question.title.endsWith(" follow-up"))
    byTitle = roundByTitle(track, question.title.slice(0, -" follow-up".length));
  if (byTitle) ids.push(byTitle);
  return ids;
}

function bankAnswerFor(track, question) {
  const byId = own(own(bankAnswers, track), question.id);
  if (byId) return byId;
  const practice = Object.hasOwn(practiceCases, track)
    ? practiceCases[track].find(item => item.id === question.id)?.answer
    : undefined;
  if (practice) return practice;
  if (typeof question.title !== "string") return undefined;
  if (Object.hasOwn(bank, track)) {
    const row = bank[track].find(([title]) => title === question.title);
    if (row) return own(own(bankAnswers, track), kebab(row[0]));
  }
  if (Object.hasOwn(practiceCases, track))
    return practiceCases[track].find(item => item.title === question.title)?.answer;
  return undefined;
}

function oralAnswerFor(track, question) {
  const entries = own(oralAnswers, track);
  for (const id of roundIdsFor(track, question)) {
    const entry = own(entries, id);
    if (entry) return entry;
  }
  return undefined;
}

/** The model answer for a session item, or undefined. Never throws on bad input. */
export function answerFor(track, question, level) {
  if (!question || typeof question !== "object") return undefined;
  let paragraphs;
  if (typeof question.roundId === "string" || question.kind === "Discussion"
      || question.kind === "Follow-up") {
    const round = oralAnswerFor(track, question);
    paragraphs = question.kind === "Follow-up" ? round?.followUp : round?.answer;
  } else {
    paragraphs = bankAnswerFor(track, question);
  }
  if (!Array.isArray(paragraphs) || paragraphs.length === 0) return undefined;
  // Level notes are written for scenario answers; spoken rounds are past-experience stories.
  const spoken = question.kind === "Discussion" || question.kind === "Follow-up"
    || typeof question.roundId === "string";
  const note = spoken ? undefined : own(own(answerLevelNotes, track), level);
  return { paragraphs: [...paragraphs], levelNote: typeof note === "string" ? note : "" };
}

/** Example scenarios for a spoken round's opening question; otherwise an empty list. */
export function examplesFor(track, question) {
  if (!question || typeof question !== "object" || question.kind !== "Discussion") return [];
  const examples = oralAnswerFor(track, question)?.examples;
  return Array.isArray(examples) ? [...examples] : [];
}
