// Level-specific openings and model answers for SQL.
export default {
  complete: true,
  practical: {
    "headcount-rollup": {
      opening: {
        Junior: "Using staff(id, manager_id), return every manager with the total number of people beneath them at any depth. A missing manager_id marks a root. Take the rows (1, NULL), (2, 1), (3, 2) and (4, 2).",
        "Mid-level": "Using staff(id, manager_id), return every manager with the total number of people beneath them at any depth, counting each person once. Rows with a missing manager are roots, a manager_id can point at a row that does not exist, and bad data may contain a loop.",
        Senior: "staff(id, manager_id) holds 200 million rows across thousands of companies, trees are up to 12 levels deep, and one manager has 20 million direct reports. Return every manager with the total number of people beneath them at any depth, counting each person once, and stop safely on a loop.",
      },
      answer: {
        Junior: [
          "Approach: build the list of every manager and member pair with a recursive query, then count the members per manager. Query (PostgreSQL): WITH RECURSIVE tree AS (SELECT id AS manager, id AS member FROM staff UNION SELECT t.manager, s.id FROM tree AS t JOIN staff AS s ON s.manager_id = t.member) SELECT manager, COUNT(*) - 1 AS people_beneath FROM tree GROUP BY manager HAVING COUNT(*) > 1 ORDER BY manager; The first part starts every person as their own member, and the second part adds the direct reports of each member found so far.",
          "Prediction: manager 1 reaches 1, 2, 3 and 4, so 4 - 1 = 3 people beneath. Manager 2 reaches 2, 3 and 4, so 2. Persons 3 and 4 only reach themselves, so HAVING COUNT(*) > 1 drops them. The result is (1, 3) and (2, 2). The minus one removes the manager from their own count.",
        ],
        "Mid-level": [
          "Query: the same recursive pair list, written with UNION and not UNION ALL. UNION discards any pair it has already produced, so each person is counted once per manager, and a loop stops after one lap because the repeated pair adds nothing new. UNION ALL on a loop would run until the server stops it. Constraints relied on: id is the primary key, manager_id is nullable with no enforced foreign key, and a person can appear only once as a member of a given manager.",
          "Test rows: (1, NULL), (2, 1), (3, 2), (4, 9), (5, 6), (6, 5). The result is (1, 2), (2, 1), (5, 1) and (6, 1). Person 4 points at a missing manager 9, so it joins no tree, and 9 gets no row because the starting rows come only from staff. Persons 5 and 6 report to each other: each counts the other once and stops. PostgreSQL 14 and later also offers a CYCLE clause, which is worth checking in the documentation for your version.",
        ],
        Senior: [
          "Listing every manager and member pair costs the sum of all depths: with an average depth of 6 that is about 1.2 billion pairs of 16 bytes, near 19 GB of temporary data, and the 20 million direct reports add 20 million pairs for their one manager alone. Prefer a bottom-up rollup. Walk down once from the roots: WITH RECURSIVE t AS (SELECT id, 1 AS depth FROM staff WHERE manager_id IS NULL UNION ALL SELECT s.id, t.depth + 1 FROM staff AS s JOIN t ON s.manager_id = t.id WHERE t.depth < 64) SELECT id, depth INTO TEMP lvl FROM t;",
          "Then create a temporary table sizes(id, n) with n = 1 for every row of lvl, and for each depth d from the deepest to 2 run one UPDATE: UPDATE sizes AS p SET n = p.n + c.n FROM (SELECT s.manager_id AS id, SUM(z.n) AS n FROM lvl AS l JOIN staff AS s ON s.id = l.id JOIN sizes AS z ON z.id = l.id WHERE l.depth = d GROUP BY s.manager_id) AS c WHERE p.id = c.id; People beneath a manager is n - 1. Each person is read once in the walk and once in the rollup, so the cost grows with 200 million rows, not with the depth sum, and a loop can never be reached from a root.",
          "Skew and validation: the manager with 20 million reports collapses into one grouped row per level, so the update touches one row. Never partition by manager_id. Rows not in lvl are loops or dangling managers, so report that count separately. Check that n - 1 for each root equals the number of its descendants from an independent recursive count on 1,000 random roots, that the sum of n over roots equals the rows in lvl, and that lvl plus the unreached rows equals the table count.",
        ],
      },
    },
    "median-time-to-resolve": {
      opening: {
        Junior: "In PostgreSQL, use tickets(id, team, opened_at, closed_at) to report each team's median hours to resolve, ignoring tickets that are still open. Take team A tickets resolved in 2, 4 and 10 hours, team B tickets resolved in 1 and 3 hours, and team C with one open ticket.",
        "Mid-level": "In PostgreSQL, use tickets(id, team, opened_at, closed_at) to report each team's median hours to resolve. Ignore tickets that are still open, average the two middle values when the count is even, and say what a team with no closed tickets returns. A few rows have a closed_at earlier than opened_at.",
        Senior: "tickets(id, team, opened_at, closed_at) holds 500 million rows across 40,000 teams, and one team owns 50 million of them. Report each team's median hours to resolve for a dashboard that refreshes every hour, ignoring open tickets and averaging the two middle values when the count is even.",
      },
      answer: {
        Junior: [
          "Approach: turn each closed ticket into hours, then take the 50th percentile per team. Query (PostgreSQL): SELECT team, PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM closed_at - opened_at) / 3600.0) AS median_hours FROM tickets WHERE closed_at IS NOT NULL GROUP BY team ORDER BY team; PERCENTILE_CONT interpolates between neighbours, so with an even count it returns the average of the two middle values, and with an odd count it returns the middle value itself.",
          "Prediction: team A has 2, 4 and 10, so the median is 4. Team B has 1 and 3, so the median is the average, 2. Team C has only an open ticket, which the WHERE clause removes, so team C has no row at all. Other databases name this function differently or use a ROW_NUMBER and COUNT method, so state the dialect first.",
        ],
        "Mid-level": [
          "Query: SELECT team, PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM closed_at - opened_at) / 3600.0) FILTER (WHERE closed_at >= opened_at) AS median_hours, COUNT(*) FILTER (WHERE closed_at IS NULL) AS still_open FROM tickets GROUP BY team ORDER BY team; The FILTER keeps open tickets, whose closed_at is NULL, and tickets with a negative duration out of the median. A comparison with NULL is unknown, so open tickets fail the filter without a separate test. A team with no usable tickets returns a row with a NULL median, which is honest, where 0 would look like an instant fix.",
          "Test rows: team A with 2, 4, 6 and 10 hours gives 5, the average of 4 and 6. Team B with one ticket of 3 hours gives 3. Team C with only an open ticket gives NULL and still_open 1. Team D with one ticket closed an hour before it opened and one of 8 hours gives 8, and the bad row should be counted and reported. A portable method numbers the rows with ROW_NUMBER, counts them with COUNT(*) OVER (PARTITION BY team), and averages the rows numbered (n + 1) / 2 and (n + 2) / 2 with integer division.",
        ],
        Senior: [
          "An exact median needs the closed tickets of a team in order, so the cost is a sort per team. Store the duration in a column when a ticket closes, since a closed ticket never changes, and use the same query on it. The largest team holds 50 million values of about 16 bytes, 0.8 GB, so run the job with SET LOCAL work_mem = '1GB' to sort it in memory. Without that the sort spills to disk, and EXPLAIN (ANALYZE, BUFFERS) shows Sort Method: external merge.",
          "A full recompute scans about 30 GB at 2 GB/s, 15 seconds, and sorts 500 million values in a few minutes, which is acceptable once but wasteful every hour. Keep a team_medians table, and each hour recompute only the teams with a ticket closed or corrected since the last refresh, found with an index on closed_at. A typical hour touches a small share of the 40,000 teams. As far as I know PostgreSQL does not run ordered-set aggregates as partial aggregates, so one process sorts each team, and the work is split by running several queries over disjoint team ranges. Confirm this in the documentation for your version.",
          "Skew and validation: the 50 million row team is one sort in one process, so it sets the job time, and a hash partition by team would not split it. Check that the tickets used, plus open tickets, plus bad rows equal the table count. Recompute the large team and 1,000 random teams with the ROW_NUMBER method and compare exactly, including teams with an even count. Alert when a team has closed tickets but a NULL median, or when the refresh takes longer than the hour.",
        ],
      },
    },
    "coupon-income": {
      opening: {
        Junior: "Using holdings(account, bond, principal) and bonds(id, annual_rate), report annual coupon income per account for bonds yielding above 3 percent. Take holdings (A, 1, 1000), (A, 2, 2000), (B, 1, 500) and bonds (1, 4.0), (2, 3.0), where the rate is a percent.",
        "Mid-level": "Using holdings(account, bond, principal) and bonds(id, annual_rate), report annual coupon income per account for bonds yielding above 3 percent. An account can hold several lots of one bond, and some rates are not yet known.",
        Senior: "holdings(account, bond, principal) has one billion rows, and bonds(id, annual_rate) has one million rows. Report annual coupon income per account for bonds yielding above 3 percent. A few omnibus accounts hold millions of lots, and the figures feed statements, so rounding must be exact.",
      },
      answer: {
        Junior: [
          "Approach: join each holding to its bond, keep bonds with annual_rate > 3, multiply principal by the rate divided by 100, and add up per account. Query: SELECT h.account, SUM(h.principal * b.annual_rate / 100) AS coupon FROM holdings AS h JOIN bonds AS b ON b.id = h.bond WHERE b.annual_rate > 3 GROUP BY h.account ORDER BY h.account; The rate column is a percent, so 4.0 means 4 percent and the division by 100 is needed.",
          "Prediction: account A holds bond 1 at 4.0 percent, which gives 1000 x 4.0 / 100 = 40.00. Its bond 2 sits at exactly 3.0, and the test is strict, so it contributes nothing. Account B holds 500 of bond 1, which gives 20.00. The result is A with 40.00 and B with 20.00. An account whose bonds all yield 3 or less has no row at all. Use a numeric type, not floating point, for money and rates.",
        ],
        "Mid-level": [
          "Query: the same join and filter, with SUM(h.principal * b.annual_rate / 100). Constraints relied on: bonds.id is the primary key, so the join cannot multiply holdings. Lots of the same bond in one account are separate rows and are summed. principal and annual_rate are numeric, not float, so 3.000 compares exactly. A NULL annual_rate fails the comparison and drops the bond, which is right when the rate is unknown, and a NULL principal is ignored by SUM.",
          "Test rows: bonds (1, 3.125), (2, 3.000), (3, NULL) and holdings (A, 1, 1000), (A, 1, 200), (A, 2, 5000), (A, 3, 100), (B, 2, 100). Account A earns (1000 + 200) x 3.125 / 100 = 37.50, because bond 2 is exactly at the threshold and bond 3 has no rate. Account B has no row. A tempting shortcut is >= 3, which would add 150.00 for A and create a row of 3.00 for B. State the rate unit first, since a fractional rate such as 0.03125 needs no division by 100.",
        ],
        Senior: [
          "Query: the same join and filter. Expected plan: filter bonds first and hash them as the build side, which is about one million rows at 40 bytes, 40 MB, a single batch. Then a Parallel Seq Scan of holdings probes that hash. The table is about 40 GB at 40 bytes a row, so 16 workers reading 0.5 GB/s each take about 5 seconds if storage sustains 8 GB/s, and longer otherwise. An index on holdings does not help, because the filter keeps a large share of bonds and every account is needed.",
          "Partition holdings by hash of account into 64 partitions of about 16 million rows. GROUP BY account then matches the partition key, so each partition aggregates alone with no cross-partition merge, and a Partial HashAggregate in each worker keeps an omnibus account with millions of lots from overloading one process. Keep principal as numeric(18,2) and the rate as numeric(6,3). The sum is exact and rounds once, at the final presentation, which avoids the drift of floating point.",
          "Validation under skew: the total over all accounts must equal one ungrouped SUM over the filtered join. Rerun the 20 largest accounts and 1,000 random accounts with a brute-force query. Count holdings whose bond is missing from bonds with an anti-join, which should be zero. Compare against a float shadow calculation and alert if any account differs by more than 0.01. Read pg_stats for the account column to confirm the planner knows the omnibus accounts.",
        ],
      },
    },
    "first-successful-deployment": {
      opening: {
        Junior: "Given deploys(id, service, finished_at, status), return the first success per service and the status of the deployment immediately before it. Take the api rows (1, 10:00, failed), (2, 11:00, success) and (3, next day 09:00, success).",
        "Mid-level": "Given deploys(id, service, finished_at, status), return the first success per service and its immediately preceding deployment status. Two deployments of one service can finish at the same instant, and some services never succeed.",
        Senior: "deploys(id, service, finished_at, status) holds one billion rows across 50,000 services, and one service owns 100 million of them. Return the first success per service and the status of the deployment right before it, in seconds, not minutes.",
      },
      answer: {
        Junior: [
          "Approach: number each service's deployments in time order and read the previous status before filtering. Query: WITH ordered AS (SELECT id, service, finished_at, status, LAG(status) OVER (PARTITION BY service ORDER BY finished_at, id) AS prev_status, ROW_NUMBER() OVER (PARTITION BY service, status ORDER BY finished_at, id) AS rn FROM deploys) SELECT service, id, finished_at, prev_status FROM ordered WHERE status = 'success' AND rn = 1; The window functions run before the WHERE clause, so the failure before the first success is still visible.",
          "Prediction: for api, LAG gives NULL, failed, success for ids 1, 2, 3. Among successes, id 2 has rn 1 and id 3 has rn 2. The result is one row: api, id 2, 11:00, previous status failed. If the first success is also the very first deployment, prev_status is NULL, which means there was no earlier deployment, not an unknown status.",
        ],
        "Mid-level": [
          "Query: the same LAG and ROW_NUMBER, ordered by finished_at then id. Constraints relied on: id is unique, so ordering by (finished_at, id) is a total order and the predecessor is deterministic even when two deployments finish at the same instant. finished_at is NOT NULL for finished rows. A service with no success returns no row, so say whether a missing row is acceptable or whether a LEFT JOIN from a services table should list it with NULLs.",
          "Test rows: (1, api, 10:00, failed), (2, api, 11:00, success), (3, web, 12:00, success), (4, web, 12:00, failed), (5, cron, 09:00, failed). The result is api with id 2 and previous status failed, and web with id 3 and previous status NULL, because the tie at 12:00 is resolved by id so id 3 comes first. cron has no success and no row. The tempting shortcut is to filter to successes before LAG. It then reports NULL for api, which hides the failed deployment that preceded the first success.",
        ],
        Senior: [
          "Query: avoid scanning the table. Drive from the 50,000 services with a lateral lookup: for each service take the first success with ORDER BY finished_at, id LIMIT 1 on a partial index (service, finished_at, id) WHERE status = 'success'. Then a second lateral finds the predecessor with a row comparison, (finished_at, id) < (first.finished_at, first.id) ORDER BY finished_at DESC, id DESC LIMIT 1, using a full index (service, finished_at, id) INCLUDE (status).",
          "Expected plan: a Nested Loop over services with two Limit 1 index scans per service, loops=50,000, so about 100,000 probes at roughly 100 microseconds each, which is about 10 seconds on one core and under 1 second in parallel. The window-function version would sort or stream all one billion rows, and the 100-million-row service alone would need about 100 million index entries of work. A service with no success hits the empty partial index and returns at once.",
          "Skew and validation: the large service costs the same two probes as a small one, because both scans stop at the first row. Validate by running the window-function query on 20 services, including the largest and one with no success, and compare results. EXPLAIN (ANALYZE, BUFFERS) should show buffers per loop near 4 to 6. Check that every service in the services table appears in exactly one of the output or an anti-join list of services with no success, and that a duplicate (service, finished_at, id) cannot exist.",
        ],
      },
    },
    "seven-day-error-ratio": {
      opening: {
        Junior: "Given daily(service, day, requests, errors), calculate for each row the error ratio over the trailing seven calendar days. Take the api rows (June 1, 100, 10), (June 2, 300, 6) and (June 10, 200, 4), noting that June 3 to 9 are missing.",
        "Mid-level": "Given daily(service, day, requests, errors), calculate a trailing seven-calendar-day error ratio. Some days have no row, some days have zero requests, and the ratio must be weighted by requests.",
        Senior: "daily(service, day, requests, errors) holds one billion rows, about 2.7 million services over a year. Calculate the trailing seven-calendar-day error ratio for every row, weighted by requests. State how you would compute it daily without rescanning history.",
      },
      answer: {
        Junior: [
          "Approach: add up errors and requests over the current day and the six days before it, then divide the sums. Query (PostgreSQL 11 or later): SELECT service, day, 1.0 * SUM(errors) OVER w / NULLIF(SUM(requests) OVER w, 0) AS error_ratio FROM daily WINDOW w AS (PARTITION BY service ORDER BY day RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW) ORDER BY service, day; The RANGE frame is measured in calendar days, so missing days simply contribute nothing.",
          "Prediction: June 1 sees only itself, 10 / 100 = 0.10. June 2 sees both rows, 16 / 400 = 0.04. June 10 looks back to June 4, so June 1 and June 2 are outside, and it sees only itself, 4 / 200 = 0.02. Averaging the daily ratios would give 0.06 for June 2, which overweights the small day. Dividing totals is the correct weighting.",
        ],
        "Mid-level": [
          "Query: the same RANGE window, with NULLIF(SUM(requests) OVER w, 0) so a window with zero requests gives NULL and not a division error or a false zero. Add COUNT(*) OVER w AS days_observed so a reader can see that a ratio rests on one day or seven. Constraints relied on: (service, day) is unique, day is a date, and requests and errors are non-negative with errors at most requests.",
          "Test rows: (api, June 1, 0, 0), (api, June 2, 0, 0), (api, June 3, 50, 5), (api, June 12, 40, 2). The ratios are NULL, NULL, 0.10 and 0.05, because June 12 looks back only to June 6. A ROWS BETWEEN 6 PRECEDING frame counts rows, not days, so June 12 would include all four rows and report 7 / 90 = 0.078, wrong. To emit a ratio for days with no row, join a generated calendar first. Cost: one sorted pass per service.",
        ],
        Senior: [
          "Expected plan: an Index Only Scan on (service, day) INCLUDE (requests, errors) that delivers rows already ordered, feeding a WindowAgg with no sort. With integer counts the RANGE frame advances in constant time per row, so one billion rows is a single pass of about 1 to 2 microseconds a row, 1,000 to 2,000 seconds in one process. As far as I know, PostgreSQL does not spread one window step across parallel workers, so split a backfill by hash bucket of service across 64 sessions, about 30 seconds each.",
          "Do not recompute history. Store each day's ratio and compute the new day with a query that reads only the last seven days, WHERE day BETWEEN :d - 6 AND :d, against a table range-partitioned by day so pruning reads 7 partitions, about 7 / 365 of the data. A late correction to one day only requires recomputing that day and the six after it. Keep requests and errors as bigint and the ratio as numeric.",
          "Skew and validation: some services have a row every day and many are sparse, and one service may have millions of rows if the key is wider than service and day. Check the sample of 1,000 (service, day) pairs against a brute-force sum over the seven calendar days. Assert that ratio is between 0 and 1, that the output row count equals the input row count, and that days_observed is never above 7. Compare the busiest hash bucket's runtime with the median.",
        ],
      },
    },
    "overlapping-subscriptions": {
      opening: {
        Junior: "For plans(id, account, start_at, end_at) with half-open periods, find accounts with overlapping periods. A NULL end means still active. Take (1, A, Jan 1, Feb 1), (2, A, Jan 20, NULL) and (3, B, Jan 1, Feb 1).",
        "Mid-level": "For plans(account, start_at, end_at), find accounts with overlapping half-open periods. Null end means still active, and each row also has a unique id. Periods can be nested or adjacent, and an account can hold three overlapping plans at once.",
        Senior: "plans(id, account, start_at, end_at) holds one billion rows over 100 million accounts, and one reseller account owns five million plans. Find accounts with overlapping half-open periods, where a NULL end means still active, and explain why a self-join fails here.",
      },
      answer: {
        Junior: [
          "Approach: compare each pair of plans of one account, once. Two half-open periods overlap when each starts before the other ends. Query: SELECT DISTINCT a.account FROM plans AS a JOIN plans AS b ON b.account = a.account AND a.id < b.id AND a.start_at < COALESCE(b.end_at, 'infinity') AND b.start_at < COALESCE(a.end_at, 'infinity'); The a.id < b.id test avoids pairing a plan with itself and counting each pair twice, and 'infinity' stands for a NULL end.",
          "Prediction: plans 1 and 2 belong to A. Plan 1 starts Jan 1, before plan 2 ends at infinity, and plan 2 starts Jan 20, before plan 1 ends on Feb 1, so they overlap from Jan 20 to Feb 1. Account B has one plan and no pair. The result is the single account A.",
        ],
        "Mid-level": [
          "Query: the same self-join with an extra test on both sides, (end_at IS NULL OR end_at > start_at), so an empty period does not count. Constraints relied on: id is unique, start_at is NOT NULL, and there is no CHECK on end_at, so empty periods are possible, which is why the query filters them. Nested periods are caught because the two inequalities are symmetric. Adjacent periods are not, since [Jan 1, Feb 1) and [Feb 1, NULL) fail b.start_at < a.end_at when both are Feb 1.",
          "Test rows: (1, A, Jan 1, Feb 1), (2, A, Feb 1, NULL), (3, A, Jan 10, Jan 10), (4, B, Jan 1, Mar 1), (5, B, Jan 10, Jan 20), (6, B, Jan 15, Feb 1). Account A returns nothing: plans 1 and 2 are adjacent, and plan 3 is empty. Without the emptiness test, pair 1 and 3 would falsely match. Account B has three overlapping pairs, 4-5, 4-6 and 5-6, and DISTINCT returns B once. The result is B only. A GiST exclusion constraint on tstzrange(start_at, end_at) would prevent overlaps at write time.",
        ],
        Senior: [
          "A self-join is quadratic per account. The reseller with five million plans makes about 5,000,000 x 4,999,999 / 2, roughly 1.25 x 10^13 pairs, which cannot finish. Use a sweep instead: per account order plans by start_at and id, and flag a plan if the largest end among earlier plans is above its start. Query: SELECT DISTINCT account FROM (SELECT account, start_at, MAX(COALESCE(end_at, 'infinity')) OVER (PARTITION BY account ORDER BY start_at, id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prior_end FROM plans WHERE end_at IS NULL OR end_at > start_at) AS t WHERE prior_end > start_at;",
          "Expected plan: an Index Only Scan on (account, start_at, id) INCLUDE (end_at) feeding a streaming WindowAgg with no sort, one pass of one billion rows at about 40 bytes, 40 GB. Hash-partition plans by account into 64 partitions so each worker session handles about 16 million rows independently. The reseller is one long sequential partition group handled in linear time. Adjacent periods are not flagged, because an earlier end equal to the next start fails the strict test.",
          "Validation under skew: run the pairwise self-join on every account with at most 1,000 plans and compare the account lists with the sweep. Check the reseller separately by sampling 10,000 of its plans. Count how many accounts have a NULL end on more than one plan, which must be a subset of the output. Add the exclusion constraint going forward, so the nightly query becomes a monitor that should return zero.",
        ],
      },
    },
    "retention-cohort": {
      opening: {
        Junior: "Using events(user_id, at, kind), calculate day-seven return rate by UTC signup date, counting distinct users. Take (u1, Mar 1 10:00, signup), (u1, Mar 8 09:00, open) and (u2, Mar 1 12:00, signup), and treat March 10 as the last complete day.",
        "Mid-level": "Using events(user_id, at, kind), calculate day-seven return rate by UTC signup date, counting distinct users. Some users send several events a day, some sign up twice, and the latest cohorts have not finished their seventh day.",
        Senior: "events(user_id, at, kind) holds one billion rows for a year, with about 200,000 signups a day. Calculate day-seven return rate by UTC signup date, counting distinct users, and run it daily. One bot account can send ten million events on a single day.",
      },
      answer: {
        Junior: [
          "Approach: find each user's signup date, find the dates each user was active after signup, and count how many cohort members were active exactly seven days later. Query: WITH signup AS (SELECT user_id, MIN((at AT TIME ZONE 'UTC')::date) AS cohort FROM events WHERE kind = 'signup' GROUP BY user_id), active AS (SELECT DISTINCT user_id, (at AT TIME ZONE 'UTC')::date AS day FROM events WHERE kind <> 'signup') SELECT s.cohort, COUNT(*) AS users, COUNT(a.user_id) AS returned FROM signup AS s LEFT JOIN active AS a ON a.user_id = s.user_id AND a.day = s.cohort + 7 WHERE s.cohort + 7 <= DATE '2024-03-10' GROUP BY s.cohort;",
          "Prediction: u1 and u2 both sign up on March 1, so the cohort has 2 users. u1 opened the app on March 8, which is March 1 plus 7, so returned is 1. u2 did nothing. The result is March 1, users 2, returned 1, a rate of 0.50. The WHERE clause keeps only cohorts whose day seven is complete.",
        ],
        "Mid-level": [
          "Query: the same query, with returned divided by users for the rate. Constraints relied on: events has no unique key on user and time, so DISTINCT in the active step makes repeated events count once, and MIN picks one signup date for a user who signed up twice. Time zone is explicit, AT TIME ZONE 'UTC'. A cohort is eligible only when cohort + 7 is on or before the last complete UTC day, so partial days are not mixed in as zeros.",
          "Test rows with March 10 as the last complete day: u1 signs up March 1 and opens twice on March 8. u2 signs up March 1 and opens only on March 2. u3 signs up March 5 and has no events. u4 signs up twice on March 2 and opens on March 9. March 1 gives 2 users, 1 returned, 0.50, not 1.00, because the two opens count once. March 2 gives 1 user and rate 1.00, because u4 counts once. March 5 is excluded, not shown as 0 percent.",
        ],
        Senior: [
          "Expected plan: range-partition events by day, 365 partitions of about 2.7 million rows. The cohort for day D needs only partition D for signups and partition D + 7 for activity, about 5.5 million rows instead of one billion. Build a hash of the 200,000 signup user ids, about 10 MB, and run a Hash Semi Join against partition D + 7. Use EXISTS, not DISTINCT then join: the semi join returns each user at most once and needs no DISTINCT sort, so the bot's ten million events cost one pass over its rows rather than a sort.",
          "Run it daily when day D + 7 closes, and store the triple (cohort, users, returned) in a rollup table. A full backfill reads 2 x 365 partitions, about 117 GB at roughly 160 MB each, which is a few minutes with parallel workers. Index (user_id) on the activity partitions is optional, because the semi join is a hash join and reads each partition once.",
          "Skew and validation: the bot is one user and cannot change users or returned, but would dominate a DISTINCT step. Assert returned <= users for every cohort. Assert that the total of users over all stored cohorts equals COUNT(DISTINCT user_id) among signup events whose cohort day + 7 is on or before the last closed day and inside the stored window. Recompute three random cohorts with an independent query that joins the other way, from activity back to signups. Test the UTC midnight boundary with events at 23:59:59 and 00:00:00, and check that a cohort never appears before its day seven closes.",
        ],
      },
    },
    "reconcile-two-ledgers": {
      opening: {
        Junior: "Compare billing(id, amount) with settlements(id, amount). Return IDs missing from either side and IDs with unequal amounts. Take billing (1, 100), (2, 50), (3, 75) and settlements (2, 50), (3, 70), (4, 20).",
        "Mid-level": "Compare billing(id, amount) with settlements(id, amount). Return missing IDs and unequal amounts in either direction. Some amounts are NULL, and a settlement can arrive in several parts.",
        Senior: "billing(id, amount) and settlements(id, amount) each hold one billion rows. Return IDs missing from either side and IDs with unequal amounts, once per night, and prove that the report loses no row.",
      },
      answer: {
        Junior: [
          "Approach: a FULL OUTER JOIN on id keeps rows from both sides, and a filter keeps only the differences. Query: SELECT COALESCE(b.id, s.id) AS id, b.amount AS billed, s.amount AS settled, CASE WHEN b.id IS NULL THEN 'missing in billing' WHEN s.id IS NULL THEN 'missing in settlements' ELSE 'amount mismatch' END AS problem FROM billing AS b FULL OUTER JOIN settlements AS s ON s.id = b.id WHERE b.id IS NULL OR s.id IS NULL OR b.amount IS DISTINCT FROM s.amount ORDER BY 1;",
          "Prediction: id 1 is only in billing, so it is reported as missing in settlements with amount 100. Id 2 matches at 50 and is left out. Id 3 is on both sides with 75 against 70, so it is an amount mismatch. Id 4 is only in settlements, with amount 20. The result is three rows: ids 1, 3 and 4.",
        ],
        "Mid-level": [
          "Query: the same full join, but first collapse each side to one row per id with SUM(amount) GROUP BY id if an id can have several rows, such as partial settlements. Constraints relied on: after collapsing, id is unique on both sides, otherwise the join multiplies rows and invents mismatches. Use IS DISTINCT FROM, not <>, because <> returns unknown for NULL and silently hides the difference.",
          "Test rows: billing (5, NULL), (6, NULL), (7, 10) and settlements (5, NULL), (6, 40), (7, 10). With IS DISTINCT FROM the report holds id 6, where a missing amount faces 40. Id 5 matches because both sides are NULL, which is a policy choice and may deserve its own flag. With <> the report is empty and id 6 is lost. Note that SUM of a group with only NULLs is NULL, so a NULL billing amount stays visible instead of turning into zero.",
        ],
        Senior: [
          "Expected plan: both tables are about 32 GB at 32 bytes a row. A single hash full join would need a 32 GB build side, so hash-partition both tables by id into 128 partitions and enable partition-wise joins. Each pair holds 1e9 / 128, about 7.8 million rows a side, and its hash table is about 310 MB, one batch at work_mem of 512 MB. Parallel workers handle pairs, and the whole join reads about 64 GB once, roughly 30 seconds at 2 GB/s. A merge full join over the two primary key indexes is the alternative, with no hash memory.",
          "Skew is mild if ids are sequential or random and hashed, but a hot id range or many repeated ids per side breaks the partitions. Check the maximum partition row count against the average, and check duplicate keys with a COUNT(*) against COUNT(DISTINCT id) per partition. Keep amounts as numeric and compare with IS DISTINCT FROM so NULL differences are not hidden.",
          "Proof that nothing is lost: with m matched ids, o_b ids only in billing and o_s ids only in settlements, assert m + o_b equals the billing row count and m + o_s equals the settlements row count. Also assert that SUM(billed) minus SUM(settled) over the report equals the difference of the two table totals. Run the check as part of the job and fail it on any imbalance. Sample 1,000 reported ids and look them up directly.",
        ],
      },
    },
    "longest-green-streak": {
      opening: {
        Junior: "Given checks(service, day, status), one row per service per UTC date, return the longest streak of consecutive passing days for each service. Take the api rows (June 1, pass), (June 2, pass) and (June 4, pass).",
        "Mid-level": "Given one check result per service per UTC date, return the longest streak of consecutive passing calendar days for each service. A missing day breaks a streak, and a service can have no passing day at all.",
        Senior: "checks(service, day, status) holds one billion rows, one per service per UTC date, across 2.7 million services. Return the longest streak of consecutive passing calendar days for each service, and keep the nightly job incremental.",
      },
      answer: {
        Junior: [
          "Approach: keep only passing days, number them per service in date order, and subtract that number from the date. Days in an unbroken run all give the same result, so a gap or a failure starts a new group. Query: WITH passing AS (SELECT service, day - (ROW_NUMBER() OVER (PARTITION BY service ORDER BY day))::int AS grp FROM checks WHERE status = 'pass'), runs AS (SELECT service, COUNT(*) AS len FROM passing GROUP BY service, grp) SELECT service, MAX(len) AS longest FROM runs GROUP BY service;",
          "Prediction: the passing days June 1, June 2 and June 4 get row numbers 1, 2 and 3. Subtracting gives May 31, May 31 and June 1, so June 1 and June 2 form a run of 2 and June 4 forms a run of 1. The result is api with longest 2. Counting passing days would say 3 and ignore the missing June 3. A service with no passing day has no row here, and a LEFT JOIN from a services table with COALESCE(longest, 0) reports it as 0.",
        ],
        "Mid-level": [
          "Query: the same grouping, joined from the services table so that a service without any passing day returns 0. Constraints relied on: (service, day) is unique, which a primary key guarantees, and a NULL status is treated as not passing, because WHERE status = 'pass' drops it. If duplicates can exist, collapse first with GROUP BY service, day HAVING BOOL_AND(status = 'pass'), so a day counts only when every result that day passed.",
          "Test rows: api passes on June 1 and 2, fails on June 3, and passes on June 4, 5 and 6. web fails on June 1 and 2. api returns 3, from June 4 to 6, and web returns 0. The failed day is outside the passing set, so the gap breaks the run. Counterexample for duplicates: if api has rows for June 1, June 2, June 2 and June 3, the row numbers run 1 to 4 and the date minus row number gives two groups of two, so the query says 2 when the true streak is 3.",
        ],
        Senior: [
          "Expected plan: one billion rows is about 40 GB. Build a partial index on (service, day) WHERE status = 'pass', so the window runs over an ordered index-only scan with no sort. Hash-partition checks by service into 64 partitions of about 16 million rows and run each in its own session, because, as far as I know, a window step in one query is not spread across workers. At about 1.5 microseconds a row, one partition takes about 25 seconds.",
          "Prefer an incremental design. Keep one state row per service with current_run, best_run and last_pass_day. Each night read only yesterday's rows, about 2.7 million, and for a passing day D set current_run to (current_run if last_pass_day = D - 1, else 0) + 1, set last_pass_day to D, and raise best_run with GREATEST. A failed or missing day needs no write, because the next pass sees last_pass_day is not the day before and restarts the run at 1. That is 2.7 million small updates a night, not a billion-row scan.",
          "Skew and validation: a service with ten years of daily results holds about 3,650 rows against a median near 365, but with millions of services the hash partitions stay balanced. Backfill by partition with the gaps-and-islands query and compare it with the incremental state for 1,000 services, including one with a gap and one that never passed. Assert that best_run is at most the count of passing days, at least 1 for any service with a pass, and never decreases from one night to the next.",
        ],
      },
    },
    "concurrent-incidents": {
      opening: {
        Junior: "Given incidents(id, opened, resolved), find the highest number of incidents open at once before a cutoff. Take (1, 10:00, 11:00), (2, 10:30, NULL), (3, 11:00, 12:00) with a cutoff of 11:30, where NULL means still open.",
        "Mid-level": "For incidents(id, opened, resolved), determine maximum simultaneous incidents before a given cutoff. Null resolution means still open, and one incident can resolve at the same instant another opens.",
        Senior: "incidents(id, opened, resolved) holds one billion rows, with alert storms that open five million incidents in the same second. Determine the maximum number of simultaneous incidents before a cutoff, treating NULL resolution as still open, without a quadratic self-join.",
      },
      answer: {
        Junior: [
          "Approach: turn each incident into two events, plus one at opened and minus one at resolved, sort the events, and keep a running total. The maximum of the running total is the answer. Query: WITH ev AS (SELECT opened AS t, 1 AS d FROM incidents WHERE opened < :cutoff AND (resolved IS NULL OR resolved > opened) UNION ALL SELECT resolved, -1 FROM incidents WHERE resolved > opened AND resolved < :cutoff) SELECT MAX(running) FROM (SELECT SUM(d) OVER (ORDER BY t, d ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running FROM ev) AS x;",
          "Prediction: incident 1 gives +1 at 10:00 and -1 at 11:00. Incident 2 gives +1 at 10:30 and never ends. Incident 3 gives +1 at 11:00, and its -1 at 12:00 is after the cutoff and is dropped. Sorted by time and then by d, the 11:00 end comes before the 11:00 start, so the totals are 1, 2, 1, 2 and the maximum is 2. With starts first the total would reach 3 for an instant that never existed, because incident 1 ends exactly when incident 3 begins.",
        ],
        "Mid-level": [
          "Query: the same sweep. Constraints relied on: opened is NOT NULL and there is no CHECK that keeps resolved above opened, so empty incidents are possible and the query filters them. Periods are half-open, [opened, resolved): an incident resolved at 11:00 is not open at 11:00, so at equal times the -1 sorts before the +1. A NULL resolved never emits an end, which clips an open incident at the cutoff, and incidents opened at or after the cutoff are excluded.",
          "Test rows with cutoff 11:30: (1, 10:00, 11:00), (2, 10:30, NULL), (3, 11:00, 12:00), (4, 11:45, NULL), (5, 10:10, 10:10). The answer is 2. Incident 4 opens after the cutoff and incident 5 is empty. A tempting shortcut is a pairwise count, for each opening time counting incidents with opened <= t AND (resolved IS NULL OR resolved > t). Taking the maximum over the opening times before the cutoff, it returns the same 2, but it compares every incident with every other one, so it is O(n²) and only fine for small tables. The sweep needs one sort, O(n log n).",
        ],
        Senior: [
          "A self-join is out: an alert storm of five million incidents in one second alone makes about 1.25 x 10^13 pairs. Use the event sweep, but avoid sorting 2 billion events, about 32 GB at 16 bytes each. Keep two B-tree indexes, on (opened) and on (resolved) WHERE resolved IS NOT NULL, and let a Merge Append of two ordered index scans produce events in (t, d) order, so the running total streams with no sort. Confirm the Merge Append in EXPLAIN.",
          "Split time into 24 monthly ranges, about 42 million incidents each, and read each range's events from the two indexes. For each month compute its net change and its largest running total. Then combine in order: the answer is the maximum over months of the carried-in count plus that month's largest prefix, where the carried-in count is the sum of earlier net changes. The heavy pass runs in parallel, and the combine step needs only 24 numbers.",
          "Skew and validation: the storm puts five million events at one timestamp, so tie order decides the answer, and ends must sort before starts at equal times. Check the invariant that the running total at the cutoff equals the count of incidents with opened < cutoff AND (resolved IS NULL OR resolved >= cutoff). Compare the busiest 10 minutes with the pairwise count, and verify that the running total never goes below zero, which would mean an end without its start.",
        ],
      },
    },
    "top-spending-teams": {
      opening: {
        Junior: "Given costs(team, month, amount), return for each month the three highest distinct team totals and every team tied at those totals. Take (alpha, 2024-01, 40), (alpha, 2024-01, 10) and (beta, 2024-01, 50).",
        "Mid-level": "Given costs(team, month, amount), return the three highest distinct monthly totals and every team tied at those totals. Teams have many cost rows in a month, some amounts are NULL, and refunds can be negative.",
        Senior: "costs(team, month, amount) holds one billion cost rows over 120 months and 50,000 teams. For each month return the three highest distinct team totals and every team tied at them. One team produces 30 percent of the rows.",
      },
      answer: {
        Junior: [
          "Approach: add up amounts per team and month first, then rank the totals inside each month with DENSE_RANK, which gives tied teams the same rank and does not skip numbers. Query: WITH totals AS (SELECT team, month, SUM(amount) AS total FROM costs GROUP BY team, month), ranked AS (SELECT team, month, total, DENSE_RANK() OVER (PARTITION BY month ORDER BY total DESC) AS rnk FROM totals) SELECT month, team, total, rnk FROM ranked WHERE rnk <= 3 ORDER BY month, rnk, team;",
          "Prediction: alpha has 40 + 10 = 50 and beta has 50. Alpha and beta tie at 50, so both get dense rank 1, and both are returned: (2024-01, alpha, 50, 1) and (2024-01, beta, 50, 1). Ranking the raw rows before adding would put beta first with 50 and alpha second with 40, which is wrong.",
        ],
        "Mid-level": [
          "Query: the same two steps, with the NULL totals removed before ranking, using HAVING SUM(amount) IS NOT NULL in the totals CTE (WHERE total IS NOT NULL inside the ranked CTE or ORDER BY total DESC NULLS LAST also work). Constraints relied on: amount is numeric, a team can have many rows in a month, and negative refunds are included in the sum. A team whose rows are all NULL gets a NULL total, and in PostgreSQL ORDER BY total DESC puts NULL first, so if the NULL total is only removed in the outer WHERE rnk <= 3, after ranking, it has already taken rank 1 and only two real totals remain. Aggregating before ranking is required, because ranking rows measures single costs, not team totals.",
          "Test: one month with totals a 90, b 80, c 80, d 70, e 70 and f 60. DENSE_RANK gives 1, 2, 2, 3, 3, 4, so a, b, c, d and e are returned, five teams for three distinct totals. RANK gives 1, 2, 2, 4, 4, 6 and drops d and e. ROW_NUMBER or LIMIT 3 returns only a, b and c and cuts the 70 tie. Cost: one hash aggregate over the rows and one small sort of the team totals per month.",
        ],
        Senior: [
          "Expected plan: one billion rows at about 40 bytes is 40 GB. Range-partition costs by month, 120 partitions of about 8.3 million rows. Each partition runs a Parallel Seq Scan feeding a Partial HashAggregate on team, at most 50,000 groups of about 100 bytes, 5 MB, so the hash table fits in cache and never spills. Finalize combines the worker results. Ranking then sorts at most 50,000 totals per month, 6 million rows in all, which is cheap.",
          "An index does not help a full aggregate, but a rollup table costs_by_team_month(team, month, total) maintained by the ingest job shrinks the read from one billion rows to 6 million. Keep the raw table for audits, and rebuild a past month from its one partition when late rows arrive.",
          "Skew and validation: the team with 30 percent of the rows owns 300 million rows, but it is one group per month, and each worker's partial aggregate absorbs it, whereas partitioning by team would overload one node. Check that the sum of all team totals equals SUM(amount) over the table. Assert that each month returns at most three distinct rnk values. Recompute two months by sorting totals and keeping ties by hand, and compare with the ranked output.",
        ],
      },
    },
    "the-latest-device-state": {
      opening: {
        Junior: "Given changes(device, field, value, at, seq), reconstruct each field of each device as of a cutoff. A NULL value is an explicit clear. Take (d1, color, red, 10:00, 1), (d1, color, blue, 11:00, 2), (d1, color, NULL, 12:00, 3) and the cutoffs 11:30 and 12:30.",
        "Mid-level": "Given changes(device, field, value, at, seq), reconstruct each field as of a cutoff. A null value represents an explicit clear, two changes can share a timestamp, and some fields are never set.",
        Senior: "changes(device, field, value, at, seq) holds one billion rows for 10 million devices with about 10 fields each. Reconstruct every field of every device as of a past cutoff. One noisy device wrote 50 million changes to a single field, and a NULL value is an explicit clear.",
      },
      answer: {
        Junior: [
          "Approach: keep only changes at or before the cutoff, then for each device and field take the newest one, ordered by time and then by sequence. A NULL value is a real change and must not be filtered out. Query (PostgreSQL): SELECT DISTINCT ON (device, field) device, field, value FROM changes WHERE at <= :cutoff ORDER BY device, field, at DESC, seq DESC;",
          "Prediction: at 11:30 the changes up to then are red and blue, and blue is newer, so the result is (d1, color, blue). At 12:30 the newest change is the clear at 12:00, so the result is (d1, color, NULL), a row with an empty value that says the field was cleared. Filtering out NULL values first would wrongly return blue at 12:30, because it would ignore the clear.",
        ],
        "Mid-level": [
          "Query: the same DISTINCT ON, or ROW_NUMBER() OVER (PARTITION BY device, field ORDER BY at DESC, seq DESC) = 1 in a subquery when other columns are needed. The filter at <= :cutoff comes before the ranking, so later changes cannot win. Constraints relied on: (device, seq) is unique, so ordering by at and then seq is total and a tie on time has one winner. Keep the NULL row to mean cleared. A field with no change at or before the cutoff produces no row, which means never set.",
          "Test rows: (d1, mode, a, 10:00, 1), (d1, mode, b, 10:00, 2), (d1, mode, NULL, 11:00, 3), (d2, mode, x, 09:00, 4). At cutoff 10:30 the result is (d1, mode, b), because the tie at 10:00 goes to seq 2, and (d2, mode, x). At cutoff 11:00 it is (d1, mode, NULL), since the cutoff is inclusive, and (d2, mode, x). A MAX(at) join without seq would return both rows at 10:00. Cost: one index scan or one sort per device and field.",
        ],
        Senior: [
          "Scanning every change at or before the cutoff and ranking would sort up to one billion rows, and the noisy device alone would sort 50 million. Instead drive from a device_fields table of about 100 million (device, field) pairs with an inner lateral lookup: JOIN LATERAL (SELECT c.value FROM changes AS c WHERE c.device = f.device AND c.field = f.field AND c.at <= :cutoff ORDER BY c.at DESC, c.seq DESC LIMIT 1) AS latest ON true. The inner join drops pairs with no change, which keeps never set apart from cleared.",
          "Index: (device, field, at DESC, seq DESC) INCLUDE (value) answers each probe with one index-only descent. Cost: 100 million probes, each touching a few pages. At 20 microseconds a probe with a warm cache that is 2,000 seconds of CPU, about 63 seconds over 32 workers. Hash-partition changes by device so a probe touches one partition. For a cutoff near now, read a maintained current-state table and use the lateral lookup only for historical cutoffs.",
          "Skew and validation: the noisy device costs one descent per field, the same as a quiet one, not 50 million sorted rows. For 1,000 random devices plus the noisy one, compare the lateral result with the DISTINCT ON query. The output row count must equal the number of distinct (device, field) pairs with a change at or before the cutoff. Count explicit NULL values before and after, since they must be preserved. A unique index on (device, seq) removes tie ambiguity, and EXPLAIN (ANALYZE, BUFFERS) should show only a handful of buffers per loop.",
        ],
      },
    },
    "salary-self-join": {
      opening: {
        Junior: "Write a PostgreSQL query over employees(id, manager_id, salary) to return employees whose salary is strictly higher than their direct manager’s. With rows (1, NULL, 100), (2, 1, 120) and (3, 1, 100), the query must return only 2.",
        "Mid-level": "Write a PostgreSQL query over employees(id, manager_id, salary) to return employees whose salary is strictly higher than their direct manager’s. Missing managers and unknown salaries should be excluded. With rows (1, NULL, 100), (2, 1, 120), and (3, 1, 100), return only 2.",
        Senior: "Write a PostgreSQL query over employees(id, manager_id, salary) to return employees whose salary is strictly higher than their direct manager’s. The table has one billion rows, manager_id is indexed, and one manager has 20 million direct reports. Missing managers and unknown salaries are excluded.",
      },
      answer: {
        Junior: [
          "Approach: join the table to itself so each employee row e meets the row m of their manager, then keep the pairs where e.salary > m.salary. Query: SELECT e.id FROM employees AS e JOIN employees AS m ON m.id = e.manager_id WHERE e.salary > m.salary; Trace: employee 1 has no manager, so the inner join drops it. Employee 2 earns 120 against the manager's 100, so it stays. Employee 3 earns 100, equal to the manager, so the strict comparison drops it. The result is the single id 2.",
          "Why it works: id is the primary key, so each employee matches at most one manager and no row is repeated. Unknown values never pass the test, because NULL compared with a number is unknown and WHERE keeps only true. Cost: one primary key lookup per employee, or one hash join over the table.",
        ],
        "Mid-level": [
          "Query: SELECT e.id FROM employees AS e JOIN employees AS m ON m.id = e.manager_id WHERE e.salary > m.salary; Constraints relied on: id is the primary key and manager_id is nullable and not an enforced foreign key, so it can dangle. The inner join removes employees with a NULL manager_id or a manager that is not in the table. The strict comparison removes ties and any pair where either salary is NULL, which gives unknown. The three given rows return only 2.",
          "Extra test rows: (4, 2, NULL), (5, 3, 150), (6, 99, 500), (7, 5, 150). Employee 4 has an unknown salary, 5 earns 150 against 100 and returns, 6 points at a missing manager, and 7 ties at 150. For all seven rows the result is 2 and 5. A LEFT JOIN with COALESCE(m.salary, 0) would also return 1 and 6, because a missing manager would be priced at zero. A NOT EXISTS version works too, but the join reads most clearly.",
        ],
        Senior: [
          "Query: the same join. Because id is the primary key, the join is many-to-one and the result has at most one billion rows. The manager with 20 million reports is a single row on the unique side, so it cannot multiply the output. Expected plan: a Hash Join, or a Merge Join over the primary key index and an index on manager_id. A nested loop would run one billion lookups, about 5,000 seconds at 5 microseconds each on one core.",
          "Memory: the build side needs id and salary, about 40 bytes a row with overhead, 40 GB for one billion rows, so the hash join batches into several passes and roughly doubles its I/O. A covering index on manager_id INCLUDE (id, salary) plus the primary key INCLUDE (salary) gives two ordered streams for a merge join with no hash memory. Add the salary filter after the join, since it compares two columns of different rows.",
          "Validation under skew: pg_stats for manager_id should list the hot manager among most_common_vals with a frequency near 0.02, since 20 million of one billion is 2 percent. Check that the joined row count equals the number of employees whose manager exists. Compare the result with a correlated subquery for the heaviest manager's reports and for 1,000 random employees. Note that a shard key on manager_id would put 2 percent of the data on one node.",
        ],
      },
    },
    "effective-rates": {
      opening: {
        Junior: "In PostgreSQL, use payments(id, paid_on, currency, amount) and fx_rates(currency, effective_on, usd_per_unit). Return each day’s USD total and the count of payments missing a rate, using the latest rate on or before payment day. Take payments (1, May 1, EUR, 10), (2, May 2, EUR, 20), (3, May 2, GBP, 5) and EUR rates 1.10 from April 30 and 1.20 from May 2.",
        "Mid-level": "In PostgreSQL, use payments(id, paid_on, currency, amount) and fx_rates(currency, effective_on, usd_per_unit). The rate key is (currency, effective_on). Return each day’s USD total and the count of payments missing a rate, using the latest rate on or before payment day. A missing rate must never contribute an assumed value.",
        Senior: "In PostgreSQL, use payments(id, paid_on, currency, amount) and fx_rates(currency, effective_on, usd_per_unit), keyed by (currency, effective_on). payments holds one billion rows over two years in 170 currencies. Return each day’s USD total and the count of payments missing a rate, using the latest rate on or before payment day.",
      },
      answer: {
        Junior: [
          "Approach: for each payment look up the one rate of its currency with the latest effective_on not after paid_on, multiply, then group by day. Query: SELECT p.paid_on, SUM(p.amount * r.usd_per_unit) AS usd_total, COUNT(*) FILTER (WHERE r.usd_per_unit IS NULL) AS missing_rates FROM payments AS p LEFT JOIN LATERAL (SELECT usd_per_unit FROM fx_rates WHERE currency = p.currency AND effective_on <= p.paid_on ORDER BY effective_on DESC LIMIT 1) AS r ON true GROUP BY p.paid_on ORDER BY p.paid_on;",
          "Prediction: payment 1 on May 1 uses the April 30 rate, 10 x 1.10 = 11.00. Payment 2 on May 2 uses the rate that starts that same day, 20 x 1.20 = 24.00. Payment 3 is in GBP, which has no rate, so it adds nothing and is counted as missing. The result is May 1 with 11.00 and 0 missing, and May 2 with 24.00 and 1 missing. The LEFT JOIN keeps payment 3, so it is counted instead of vanishing.",
        ],
        "Mid-level": [
          "Query: the same LATERAL lookup. Constraints relied on: (currency, effective_on) is the primary key, so exactly one rate wins the ORDER BY, and an index on that key makes each lookup one descent. effective_on <= paid_on means a rate that starts on the payment day applies. The LEFT JOIN keeps payments with no rate so they can be counted. SUM skips them, and a day where every payment lacks a rate returns a NULL total, which is honest, where 0 would look like a priced day.",
          "Test rows: payments (1, May 1, EUR, 10), (2, May 2, EUR, 20), (3, May 2, GBP, 5), (4, Apr 29, EUR, 8), (5, May 2, EUR, NULL) with EUR rates 1.10 from Apr 30 and 1.20 from May 2. Apr 29 has a NULL total and 1 missing, because payment 4 predates the first rate and must not borrow it. May 1 is 11.00 with 0 missing. May 2 is 24.00 with 1 missing, since the NULL amount in payment 5 is priced but adds nothing to the sum. Cost: one index lookup per payment.",
        ],
        Senior: [
          "The rate depends only on currency and day, not on the payment, so aggregate first and look up once per group. Query: WITH daily AS (SELECT paid_on, currency, SUM(amount) AS amt, COUNT(*) AS n FROM payments GROUP BY paid_on, currency) SELECT d.paid_on, SUM(d.amt * r.usd_per_unit) AS usd_total, COALESCE(SUM(d.n) FILTER (WHERE r.usd_per_unit IS NULL), 0) AS missing_rates FROM daily AS d LEFT JOIN LATERAL (SELECT usd_per_unit FROM fx_rates WHERE currency = d.currency AND effective_on <= d.paid_on ORDER BY effective_on DESC LIMIT 1) AS r ON true GROUP BY d.paid_on ORDER BY d.paid_on;",
          "Expected plan: a Parallel Seq Scan of payments, about 50 GB at 50 bytes a row, feeding a Partial HashAggregate. There are at most 730 days x 170 currencies = 124,100 groups, so the hash table is a few MB and the lateral step runs 124,100 times instead of one billion. With 16 workers at 0.5 GB/s each the scan takes about 6 seconds. An index on (paid_on, currency) INCLUDE (amount) allows an index-only scan when the visibility map is current, but the scan dominates either way.",
          "Skew and validation: one currency may hold 70 percent of the rows, which only makes one group large, and partial aggregation in each worker absorbs it. Check that SUM(n) over the groups equals the count of payments and that SUM(amt) equals the table total. Check that the group count is the same before and after the LEFT JOIN, so no group is dropped. Compare one full day with the per-payment query, and alert when missing_rates is above zero for a currency that has rates.",
        ],
      },
    },
  },
  oral: {
    "oral-counting-people": {
      opening: {
        Junior: "A shop has an orders table with one row per order. How do you count the orders, and how do you count the customers who paid, when one customer can place many orders?",
        "Mid-level": "What is the difference between counting orders and counting paying customers?",
        Senior: "A billion-row orders table joins to a larger order_items table, and a dashboard shows orders and paying customers per day. How do you keep both counts correct and fast?",
      },
      answer: {
        Junior: [
          "Core idea: state the grain first. Counting orders is COUNT(*) over a table with one row per order, or COUNT(DISTINCT order_id) if rows can repeat. Counting customers is COUNT(DISTINCT customer_id) over the orders that were paid. Example: customer 7 places orders 1 and 2 and customer 8 places order 3, all paid. Orders are 3 and paying customers are 2, because customer 7 is counted once.",
          "Cost and edges: COUNT(DISTINCT ...) has to remember every value it has seen, so it costs more than COUNT(*). Unpaid orders must be filtered out with WHERE status = 'paid' before counting customers, so a customer with only unpaid orders is not counted. NULL customer ids are skipped by COUNT(DISTINCT customer_id), so guest orders do not appear in the customer count.",
        ],
        "Mid-level": [
          "Core idea: the two numbers have different grains, so they come from different expressions. Orders are COUNT(DISTINCT order_id) and paying customers are COUNT(DISTINCT customer_id) over paid orders. Filter by status first, and decide whether a refunded order counts. Example: three paid orders from two customers give 3 and 2. Add a customer who paid and then got a refund, and the answer depends on a definition that you must state.",
          "A tempting shortcut is COUNT(customer_id), which counts rows and equals the order count, so it reports 3 and not 2. Cost: COUNT(DISTINCT) needs a hash or a sort of the values, which is O(n) memory in the number of distinct customers. If order_id is a unique key, COUNT(*) over orders is exact and cheaper. Verify that customers are at most orders for every day.",
        ],
        Senior: [
          "Core idea: compute each count at its own grain. Orders and paying customers both come from the orders table, so never join to order_items for them. One billion orders over two years is about 1.4 million a day, so an exact daily COUNT(DISTINCT customer_id) hashes at most 1.4 million ids, about 22 MB. Run it per day partition and store the result in a daily table.",
          "Distinct counts do not add across days, because a customer who pays on two days is one customer in the month but two in the sum of the daily counts. Store the distinct (day, customer_id) pairs, about 1.4 million a day, or keep a mergeable sketch per day such as HyperLogLog with an error of about 1-2 percent at typical precision. Validate that daily orders sum to the table total, that customers are at most orders on every day, and that a monthly distinct count is at most the sum of its daily counts.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: order 1 has three line items, so joining orders to items gives three rows for order 1. COUNT(*) now says 3 for one order, and COUNT(customer_id) counts that customer three times. COUNT(DISTINCT order_id) still says 1. A sum of order totals is the real trap, because the order total is repeated on all three rows and is tripled.",
        ],
        "Mid-level": [
          "Two plausible fixes are COUNT(DISTINCT) after the join, and aggregating the line items to one row per order before the join. DISTINCT repairs counts but not sums, because the order total is repeated on all three rows. Aggregating items first keeps one row per order, so every measure stays correct and the join is smaller. I choose the pre-aggregation and use DISTINCT only for counts when the join cannot be avoided.",
        ],
        Senior: [
          "The assumption that matters most is how many items an order has, since every measure stored on the order is repeated per item. Evidence that would change my decision: compare COUNT(*) with COUNT(DISTINCT order_id) on a sample of the joined result. If items per order average 3, a join turns one billion orders into about 3 billion rows, so I would pre-aggregate items or avoid the join.",
        ],
      },
    },
    "oral-tied-ranks": {
      opening: {
        Junior: "A leaderboard has the scores 9, 9, 8 and 7. What rank does each score get with RANK, and what rank does it get with DENSE_RANK?",
        "Mid-level": "When do rank and dense rank give different results?",
        Senior: "A leaderboard of 500 million scores must show the top 10 ranks per game, including every tie. When would you use RANK, DENSE_RANK or ROW_NUMBER, and what does each cost?",
      },
      answer: {
        Junior: [
          "Core idea: both functions give tied rows the same rank, and they differ in what comes next. RANK leaves a gap after a tie and DENSE_RANK does not. For scores 9, 9, 8, 7 in descending order, RANK gives 1, 1, 3, 4 and DENSE_RANK gives 1, 1, 2, 3. The two 9s share first place, and RANK skips 2 because two rows occupy rank 1.",
          "Edges: ROW_NUMBER never ties, so it gives 1, 2, 3, 4, and the order of the two 9s is arbitrary unless you add a tie-breaker. Pick RANK when the position should reflect how many rows are ahead of you, and DENSE_RANK when you want the first, second or third distinct score. Without ties they agree.",
        ],
        "Mid-level": [
          "Core idea: they differ exactly when there are ties. RANK jumps by the size of the tie and DENSE_RANK increases by one. To return the top three distinct scores with every tied row, filter dense_rnk <= 3. Filtering rnk <= 3 returns every row with fewer than three rows strictly ahead of it, which can cover fewer distinct scores.",
          "Counterexample: scores 9, 9, 9, 8. RANK gives 1, 1, 1, 4, so rnk <= 3 returns the three 9s and never shows the 8, while DENSE_RANK gives 1, 1, 1, 2 and returns all four rows. Cost: both need one sort per partition, O(n log n), or an ordered index to skip it. Only ROW_NUMBER with a tie-breaker gives a deterministic single winner.",
        ],
        Senior: [
          "Core idea: choose by the question. For the top 10 ranks including every tie, use DENSE_RANK <= 10, knowing that a tie of 5 million rows returns all 5 million. For exactly 10 rows use ROW_NUMBER with a tie-breaker, and for rows with fewer than ten ahead use RANK. Expected plan: an index on (game, score DESC) lets a WindowAgg run over ordered input per game with no sort.",
          "Cost: 500 million scores at about 24 bytes is 12 GB, one ordered pass with the index and a spilling sort of 12 GB without it. A game with 50 million scores is a single window partition, so instead use a lateral lookup per game that reads index entries in score order and stops after the tenth distinct score. Validate that the output has at most 10 distinct ranks and that the count at the last rank equals the count of rows with that score.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: with scores 9, 9 and 8, the two 9s are rank 1 and the 8 is rank 2 under DENSE_RANK, so all three appear in the top two ranks. Under RANK the 8 is rank 3, so only the two 9s appear. ROW_NUMBER with a limit of two shows two 9s, but with three 9s it would pick two of them arbitrarily.",
        ],
        "Mid-level": [
          "Two plausible readings are the top two distinct scores, which uses DENSE_RANK, and the top two positions counting ties, which uses RANK. The scores 9, 9, 8 return all three rows for the first reading and two rows for the second. I choose by asking what the product promises, a podium of two scores or two places. For prizes I take DENSE_RANK so nobody with a prize-level score is cut, and I say so.",
        ],
        Senior: [
          "The assumption that matters most is what top two ranks promises the user and how large a tie can be. Evidence that would change my decision: the largest tie group, found with GROUP BY score ORDER BY COUNT(*) DESC LIMIT 1. If a tie can cover millions of rows, DENSE_RANK returns all of them and the page breaks, so I would cap the output or add a tie-breaker and tell the user the tie size.",
        ],
      },
    },
    "oral-missing-events": {
      opening: {
        Junior: "A customers table has one row per customer and a checkout_events table has one row per completed checkout. How would you list the customers who never completed a checkout?",
        "Mid-level": "How would you identify customers who never completed checkout?",
        Senior: "customers has 200 million rows and checkout_events has two billion. How would you list the customers who never completed checkout, and what plan do you expect?",
      },
      answer: {
        Junior: [
          "Core idea: ask for customers with no matching event. Query: SELECT c.id FROM customers AS c WHERE NOT EXISTS (SELECT 1 FROM checkout_events AS e WHERE e.customer_id = c.id); Example: customers 1, 2 and 3, and events for customers 1 and 3. Customer 2 has no event, so the query returns 2.",
          "An equivalent form is a LEFT JOIN from customers to checkout_events with WHERE e.customer_id IS NULL. It keeps every customer, and the unmatched ones show NULL on the event side. Cost: with an index on checkout_events(customer_id) each customer needs one lookup, and the join form needs one pass over each table.",
        ],
        "Mid-level": [
          "Core idea: an anti-join. NOT EXISTS expresses it directly, and the planner turns it into a hash anti join, or a merge anti join when both sides are sorted. LEFT JOIN with IS NULL gives the same rows. NOT IN looks similar but behaves differently when the subquery can return NULL. Index checkout_events(customer_id), including the status, so each probe is cheap.",
          "Counterexample to a tempting shortcut: WHERE id NOT IN (SELECT customer_id FROM checkout_events). If a guest checkout has customer_id NULL, the comparison is unknown for every customer and no row is returned. Cost: one pass over the events to build a hash of distinct customer ids and one pass over customers. Filter on the completed status inside the subquery.",
        ],
        Senior: [
          "Core idea: an anti-join. Expected plan: a Hash Anti Join or a Merge Anti Join, not 200 million nested-loop probes. Building a hash of all events is wasteful, since distinct customer ids are at most 200 million, about 3.2 GB at 16 bytes. A partial index on checkout_events(customer_id) WHERE status = 'completed', scanned index-only, gives ordered ids for a merge anti join against the sorted customer primary key.",
          "Skew: a few kiosk or bot accounts with 50 million events do not matter to an anti-join, which only needs existence. Validate that the anti-join count plus the customers with at least one completed event equals the customer count. Check for NULL customer_id in events, which would break NOT IN. Sample 1,000 reported customers and confirm that each has no completed event in the raw table.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: customers 1, 2 and 3, and checkout events with customer ids 1 and NULL. With NOT IN (1, NULL), customer 2 gives 2 <> 1 true and 2 <> NULL unknown, so the whole test is unknown and customer 2 is not returned. The query returns nothing, though customers 2 and 3 never checked out. NOT EXISTS returns 2 and 3.",
        ],
        "Mid-level": [
          "Two plausible fixes are NOT EXISTS, and NOT IN with the subquery filtered by WHERE customer_id IS NOT NULL. Take customers 1, 2 and 3 with checkout events for customer 1 and one guest event with NULL: both fixes return customers 2 and 3. NOT EXISTS is safer because a NULL can appear later without anyone noticing, and the planner handles it as a proper anti-join. I choose NOT EXISTS, and I add a NOT NULL constraint on customer_id if guest events should not exist.",
        ],
        Senior: [
          "The assumption that matters most is that customer_id is never NULL in two billion event rows. Evidence that would change my decision: SELECT COUNT(*) FROM checkout_events WHERE customer_id IS NULL, which must be zero for NOT IN to be safe. NOT IN is never planned as an anti join, and with two billion rows its hashed subplan will not fit in work_mem, so it degrades to a very slow per-row subplan. I would keep NOT EXISTS regardless.",
        ],
      },
    },
    "oral-running-balances": {
      opening: {
        Junior: "An account has deposits and withdrawals in a transactions table. How do you show the balance after each transaction, and what do you order by?",
        "Mid-level": "Which ordering makes a running balance reproducible?",
        Senior: "A ledger of one billion transactions across 20 million accounts needs a running balance after every row, rebuilt daily. Which ordering and frame make it reproducible, and how do you run it?",
      },
      answer: {
        Junior: [
          "Core idea: a running balance is a running sum. Query: SELECT id, amount, SUM(amount) OVER (PARTITION BY account ORDER BY posted_at, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS balance FROM transactions; Example: amounts +100, -30 and +50 for one account give balances 100, 70 and 120. Ordering by posted_at and then id makes the order the same on every run.",
          "The id is the tie-breaker, so two transactions with the same time always appear in the same order. Cost: one sort per account, or none with an index on (account, posted_at, id). The frame with ROWS and CURRENT ROW says that each row's balance includes that row and everything before it.",
        ],
        "Mid-level": [
          "Core idea: reproducibility needs a total order, so order by a unique combination such as (posted_at, id), and state the frame explicitly. With ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW each row sees only itself and earlier rows. If you omit the frame, the default is RANGE, which includes every peer row with the same ORDER BY value.",
          "Counterexample: two deposits of 10 at the same posted_at, with only ORDER BY posted_at. Under the default RANGE frame both rows show the same balance, 20, not 10 and 20, and under ROWS their order is arbitrary. Adding id fixes both. Cost: one sort per account, O(n log n), or a streaming pass over an index.",
        ],
        Senior: [
          "Core idea: a total order and an explicit ROWS frame. Order by (account, posted_at, id) with an index on exactly those columns, so the WindowAgg reads ordered input and needs no sort. One billion rows at about 40 bytes is a 40 GB ordered pass, and the running sum keeps one numeric accumulator per account, so memory stays small.",
          "Do not rebuild history daily. Keep each account's closing balance from the previous day and compute only today's rows, opening balance + SUM(amount) OVER (...). One billion rows over 730 days is about 1.4 million rows a day. Validate that each account's final running balance equals SUM(amount) and that a rebuild equals the stored closing balance. An account with 10 million transactions is one long partition, which is still linear.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: two transactions on account 5 at 10:00:00, a deposit of 100 with id 8 and a withdrawal of 100 with id 9, from an opening balance of 0. Ordered by posted_at and then id, the balances are 100 and 0. If the order were swapped, the balance would dip to -100 for a moment, which could trigger an overdraft alert. The id tie-breaker keeps the order stable.",
        ],
        "Mid-level": [
          "Two plausible tie-breakers are the primary key id and a sequence number assigned by the source system. The id reflects insertion order, which can differ from business order when rows load in parallel, while the sequence number reflects what happened. I choose the source sequence when it exists and fall back to id. I store which one was used so that a later rebuild gives the same balances.",
        ],
        Senior: [
          "The assumption that matters most is that the tie-breaker reflects business order and never changes. Evidence that would change my decision: the share of rows that share a timestamp within an account, and whether ids come from parallel loaders. If 5 percent of rows tie and ids come from parallel loaders, balances inside a tie group are unstable, so I would require a source sequence and test that two rebuilds give identical balances.",
        ],
      },
    },
    "oral-retention-cohorts": {
      opening: {
        Junior: "Customers sign up on different days. In plain words, how would you define week-one retention for the group that signed up on the same day?",
        "Mid-level": "How would you define week-one retention?",
        Senior: "A product has 200,000 signups a day and one billion events a year. How would you define and compute week-one retention for each signup date, and keep it correct for the latest cohorts?",
      },
      answer: {
        Junior: [
          "Core idea: group customers by signup date, which is the cohort. Week-one retention is the share of the cohort who were active at least once in days 1 to 7 after signup. Example: 10 customers sign up on Monday and 4 of them are active again within the next seven days. Retention is 4 divided by 10, which is 40 percent. The denominator is everyone in the cohort, not only those who returned.",
          "Say exactly what counts as returning, such as any event after the signup event, and which clock you use, such as UTC. Count each customer once, even if they came back on five days. Cost: one pass over signups and one over events, joined on customer id.",
        ],
        "Mid-level": [
          "Core idea: three definitions up front. The cohort is the UTC signup date. The numerator is distinct customers with at least one qualifying event in days 1 to 7, not counting the signup event. The denominator is all customers in the cohort. Retention is numerator over denominator, and a cohort shows a rate only after its full window has been observed.",
          "Counterexample to a tempting shortcut: counting events instead of customers. A customer with five visits inflates the numerator, and a cohort of 10 with 4 returners and 12 events would look like 120 percent. Cost: a hash join between the cohort and the events in the window, O(events in the window). Validate that the rate is between 0 and 1 for every cohort.",
        ],
        Senior: [
          "Core idea: the same definition, read from partitions. Partition events by day. The cohort for day D needs the 200,000 signups of day D and the activity on days D + 1 to D + 7, seven partitions of about 2.7 million rows, about 19 million rows in all, not a billion. Hash the 200,000 ids, about 10 MB, and semi-join each partition with EXISTS: each user is returned at most once and no DISTINCT sort is needed, so heavy users cost one pass over their rows rather than a sort.",
          "Run it once day D + 7 is complete and store the rollup. For the latest cohorts show no rate, or mark it as partial, rather than a low number. Validate that returned is at most users for each cohort, that cohort sizes sum to total signups, and that the UTC day boundary is applied to both signup and activity. One bot with ten million events is harmless with a semi join.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: it is Thursday, and a cohort signed up on Tuesday, so only two of its seven days have passed. Counting returners now would show a low percentage that is not real. So do not report week-one retention for Tuesday's cohort yet. Report it once the seventh day has finished, and until then leave it blank or label it partial.",
        ],
        "Mid-level": [
          "Two plausible treatments are to exclude incomplete cohorts, and to show them with the observed days labeled. Excluding keeps the series comparable but hides recent changes for a week. Labeling shows early signals but invites misreading. I choose to exclude them from the retention chart and show a separate early indicator, such as day-one return, which is complete after one day.",
        ],
        Senior: [
          "The assumption that matters most is that late data arrives within a known delay. Evidence that would change my decision: the lag between event time and ingestion, measured at a high percentile. If 99 percent of events arrive within an hour but 1 percent arrive days late, a cohort closed at day 7 is slightly low, so I would recompute the last three days of cohorts nightly and track the revisions.",
        ],
      },
    },
    "oral-latest-status": {
      opening: {
        Junior: "A shipment_events table records each status change of a shipment with a time. How would you list the latest status of each shipment?",
        "Mid-level": "How would you choose the latest status for each shipment?",
        Senior: "shipment_events has two billion rows for 300 million shipments, and events can arrive hours late. How would you serve the latest status per shipment, and what plan do you expect?",
      },
      answer: {
        Junior: [
          "Core idea: rank each shipment's events from newest to oldest and keep the first. Query: SELECT shipment_id, status FROM (SELECT shipment_id, status, ROW_NUMBER() OVER (PARTITION BY shipment_id ORDER BY event_time DESC, id DESC) AS rn FROM shipment_events) AS t WHERE rn = 1; Example: events (s1, packed, 09:00), (s1, shipped, 11:00) and (s2, packed, 10:00) give s1 shipped and s2 packed.",
          "The id is a tie-breaker, so two events at the same time give one answer. In PostgreSQL, DISTINCT ON (shipment_id) with ORDER BY shipment_id, event_time DESC, id DESC is shorter. Cost: one sort per shipment, or an index on (shipment_id, event_time DESC, id DESC) so each shipment is a single lookup.",
        ],
        "Mid-level": [
          "Core idea: pick the row with the greatest event time per shipment, with a tie-breaker, using ROW_NUMBER or DISTINCT ON. Decide which time defines latest. Event time says when it happened in the world and ingestion time says when we learned of it. A status is usually decided by event time, while a report as of a past cutoff is decided by ingestion time.",
          "A tempting shortcut is MAX(event_time) joined back to the table, where two events with the same time return two rows. Another is ordering by id, which assumes ids follow event order and fails for late arrivals. Cost: an O(n log n) sort, or a covering index (shipment_id, event_time DESC, id DESC) INCLUDE (status) for an index-only lookup.",
        ],
        Senior: [
          "Core idea: avoid ranking two billion rows when only 300 million answers are needed. Drive from the shipments table with a lateral lookup, SELECT status FROM shipment_events AS e WHERE e.shipment_id = s.id ORDER BY event_time DESC, id DESC LIMIT 1, using an index-only scan on (shipment_id, event_time DESC, id DESC) INCLUDE (status). That is 300 million probes of a few buffers each.",
          "Better still, keep a latest_status table updated by the ingest path with a guard, so a late arrival does not overwrite a newer status: UPDATE ... WHERE new.event_time > current.event_time. At 20 microseconds a probe, a full recompute is 6,000 seconds on one core, about 3 minutes over 32 workers, so use it as a check. Validate by comparing 10,000 sampled shipments with the table, and compare counts.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: shipment s1 was delivered at 14:00, and then an old event, packed at 09:00, arrives at 15:00. Ranking by event time keeps delivered, because 14:00 is later than 09:00, so the late event does not change the answer. If you ranked by arrival time, the shipment would wrongly go back to packed.",
        ],
        "Mid-level": [
          "Two plausible rules are latest by event time and latest by arrival time. Event time is right for what is true now, and arrival time is right for reproducing what we reported yesterday. I choose event time for the status and store arrival time so a past report can be replayed. For a correction that really replaces a status, add an explicit supersedes flag instead of relying on a later arrival.",
        ],
        Senior: [
          "The assumption that matters most is that event time is trustworthy, with clocks in sync. Evidence that would change my decision: the rate of events whose event time is later than their arrival time, which would mean a clock is ahead, and the share of late events. If scanners across carriers disagree by minutes, I would order by a per-carrier sequence number and compare the two orderings.",
        ],
      },
    },
    "oral-weighted-averages": {
      opening: {
        Junior: "A website has a conversion rate for each day. Why is the average of two days' rates not always the rate for those two days together?",
        "Mid-level": "Why can averaging daily conversion rates distort monthly conversion?",
        Senior: "A dashboard averages daily conversion per country across 200 countries and 365 days. Why does that distort the yearly rate, how do you compute it correctly, and what does it cost?",
      },
      answer: {
        Junior: [
          "Core idea: a rate is a ratio of two totals, so combine the totals, not the rates. Example: day 1 has 10 visits and 5 purchases, which is 50 percent. Day 2 has 990 visits and 99 purchases, which is 10 percent. The average of the two rates is 30 percent, but together there are 104 purchases from 1,000 visits, which is 10.4 percent.",
          "The two days have different weights, and the busy day should count for more. So compute SUM(purchases) divided by SUM(visits). Edges: if the total visits is zero the rate is undefined, so return NULL with NULLIF(SUM(visits), 0), not 0 percent.",
        ],
        "Mid-level": [
          "Core idea: the monthly rate is SUM(conversions) / NULLIF(SUM(visits), 0), which is the visit-weighted average of the daily rates. An unweighted average gives each day equal weight, so a quiet day with a high rate pulls the result up. Store counts, not rates, in the base table, so any grouping can recompute the right ratio.",
          "Counterexample: day 1 has 1 visit and 1 purchase, 100 percent, and day 2 has 99 visits and 1 purchase, about 1.01 percent. The simple average is about 50.5 percent, while the true rate is 2 / 100 = 2 percent. Cost: one pass over the day rows, O(days). Use numeric division, since integer division would truncate the rate to 0.",
        ],
        Senior: [
          "Core idea: keep additive measures, visits and conversions, at the finest grain you need, and divide only at the last step. For 200 countries and 365 days that is 73,000 daily rows per metric, which is tiny, and rolling up to a year is a SUM over them. Dividing at the end gives the visit-weighted rate with no extra pass over raw events.",
          "If the raw data is a billion events, aggregate once into (country, day, visits, conversions) and compute every higher rate from that table. A dashboard that averages stored rates must be replaced, because averaged ratios cannot be undone. Validate with the identity that yearly conversions equal the sum of daily conversions, and compare the dashboard rate with the recomputed rate for every country, flagging differences above 0.1 percentage points. Small countries need a minimum-denominator rule.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: day 1 has 2 visits and 2 purchases, 100 percent. Day 2 has 98 visits and 2 purchases, about 2.04 percent. The unweighted average is about 51 percent, which suggests a great month. The true rate is 4 purchases from 100 visits, 4 percent. The quiet day dominated the average.",
        ],
        "Mid-level": [
          "Two plausible summaries are the average of daily rates and the ratio of totals. Take 1 visit with 1 purchase on one day and 999 visits with 9 purchases on another. The first summary gives about 50 percent and the second gives 10 / 1000 = 1 percent. I choose the ratio of totals, because it answers what fraction of all visits converted. I would show the average of daily rates only if the question is about a typical day.",
        ],
        Senior: [
          "The assumption that matters most is that daily denominators vary a lot. Evidence that would change my decision: the spread of daily visits, for example the ratio of the busiest to the quietest day, per country. If daily visits are nearly equal, the two methods agree closely, but they can differ by tens of points when the quiet days also have very different rates. I would use the ratio of totals always, since it is correct in both cases.",
        ],
      },
    },
    "oral-index-selection": {
      opening: {
        Junior: "A table events has tenant_id and created_at, and a query asks for one tenant's events in a date range. Which columns would you index, and in what order?",
        "Mid-level": "Which columns matter in an index for a tenant and time-range query?",
        Senior: "events holds 5 billion rows over two years for 20,000 tenants, and a query returns one tenant's events for one day. Which index and partitioning do you choose, and how do you check that it works?",
      },
      answer: {
        Junior: [
          "Core idea: put the equality column first and the range column second, an index on (tenant_id, created_at). Query: SELECT * FROM events WHERE tenant_id = 42 AND created_at >= DATE '2024-05-01' AND created_at < DATE '2024-05-02'; The index finds tenant 42 and then reads the day in time order. Example: tenant 42 has 1,000 rows that day among 10 million.",
          "With the reverse order, (created_at, tenant_id), the database reads the whole day for every tenant and filters out the others, which is much more work. Cost: reading a few thousand index entries instead of scanning ten million rows. Check with EXPLAIN that an Index Scan or Bitmap Scan on that index is used.",
        ],
        "Mid-level": [
          "Core idea: equality columns first, then the range column, then columns that make the index covering. (tenant_id, created_at) INCLUDE (status) lets the query read the index only, when the visibility map is current. If queries also sort by time, the index order gives ORDER BY created_at without a sort. The leading column should narrow the data most for the common query.",
          "Counterexample: (created_at, tenant_id) is good only for queries across all tenants for a day. For a tenant query it reads every row of that day, say 5 million, to return 1,000. Each extra index slows writes, so index only the queries you run. Verify with EXPLAIN (ANALYZE, BUFFERS) the buffers read and the estimated against the actual rows.",
        ],
        Senior: [
          "Core idea: with 5 billion rows the query needs partition pruning and a narrow index. Range-partition by day, so one day is one partition of about 6.8 million rows. Inside it, an index on (tenant_id, created_at) finds a tenant's rows in a few index pages plus up to one heap page per row. Expected plan: an Index Scan on exactly one partition, for roughly 1,000 rows.",
          "Validate with EXPLAIN (ANALYZE, BUFFERS) that only one partition is scanned, and compare the actual rows with the estimate. Mind the cost: 5 billion index entries of about 32 bytes is 160 GB, so confirm the index is used before keeping it, and drop older partitions' indexes if history is rarely queried. Skew from one very large tenant is covered in the follow-up.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: tenant 7 owns 40 percent of the 10 million rows in a day, 4 million. For tenant 7 the index would return 4 million entries, so the planner should choose a sequential scan, which is faster than 4 million random reads. For tenant 42 with 1,000 rows it should still use the index. The same query gets different plans depending on the tenant.",
        ],
        "Mid-level": [
          "Two plausible approaches are to leave it to the planner, which uses statistics on tenant_id to pick a scan for each value, and to split the big tenant physically, for example with list partitioning by tenant. The planner approach works if statistics are fresh and the most common values are tracked, but a prepared statement can freeze one plan. I check statistics first and partition only if one tenant dominates.",
        ],
        Senior: [
          "The assumption that matters most is that the statistics describe the hot tenant correctly. Evidence that would change my decision: pg_stats most_common_vals and frequencies for tenant_id, and the gap between estimated and actual rows for the big tenant's query. If the estimate is off by 10 times, I would raise the statistics target or create extended statistics on (tenant_id, created_at). If one tenant holds 30 percent of the rows, I would give it its own partition and index.",
        ],
      },
    },
    "oral-transaction-isolation": {
      opening: {
        Junior: "In one transaction a program reads an account balance twice, and another transaction commits a change between the two reads. How could the two reads differ?",
        "Mid-level": "How could two reads in one transaction disagree?",
        Senior: "A monthly report runs for 40 minutes over a 2 TB database that takes 5,000 writes a second. How can its reads disagree with each other, and which isolation level and settings make it reproducible without blocking writers?",
      },
      answer: {
        Junior: [
          "Core idea: under READ COMMITTED, each statement sees the data committed when that statement began. If another transaction commits between your two SELECTs, the second one sees the new value. Example: you read the balance 100, someone deposits 50 and commits, and your second read shows 150. This is called a non-repeatable read.",
          "Under REPEATABLE READ, PostgreSQL gives the whole transaction one snapshot, taken at its first statement, so both reads show 100. The price is that a write conflict can force a retry. The other transaction's change still happened, and you see it only in a new transaction.",
        ],
        "Mid-level": [
          "Core idea: in PostgreSQL, READ COMMITTED takes a new snapshot per statement, so two reads can disagree and a multi-statement report can mix states. REPEATABLE READ takes one snapshot for the transaction, so every statement agrees. SERIALIZABLE adds detection of dangerous patterns such as write skew and may abort a transaction, so callers must retry.",
          "Comparison: for a read-only report, REPEATABLE READ is enough and cheap, because it blocks nobody and fails nobody. For read-write logic that checks a rule across rows, such as two doctors on call, REPEATABLE READ allows write skew and SERIALIZABLE prevents it at the cost of retries. Test with two sessions: begin, read, commit a change from the other session, read again, and compare.",
        ],
        Senior: [
          "Core idea: use BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY, so every query in the 40-minute report shares one snapshot and writers are not blocked. At 5,000 writes a second, 40 minutes is 2,400 seconds x 5,000 = 12 million row changes, and their old versions must be kept until the snapshot ends. At about 200 bytes a version that is roughly 2.4 GB of dead tuples that vacuum cannot remove.",
          "Costs and checks: a long snapshot holds back vacuum, so watch pg_stat_activity for the oldest transaction and alert above one hour. If the report must not hold a snapshot on the primary, run it on a replica and tune max_standby_streaming_delay carefully, because replay conflicts can cancel the query. Validate reproducibility by running the report twice from one exported snapshot, with pg_export_snapshot, and comparing totals.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: a report runs three queries, for revenue, refunds and orders. Under READ COMMITTED a payment committed between query 1 and query 3 counts in orders but not in revenue, so the numbers do not match. Running all three in one REPEATABLE READ transaction gives one snapshot, so they agree. Also filter by a fixed month-end date, not by now().",
        ],
        "Mid-level": [
          "Two plausible guarantees are a single snapshot and a closed accounting period in the data itself. A snapshot makes one run self-consistent, but it does not make tomorrow's rerun equal today's if late rows are inserted for last month. A period close, where the month's data is frozen or versioned, makes reruns equal. I choose both: REPEATABLE READ for the run and an as-of cutoff for the data.",
        ],
        Senior: [
          "The assumption that matters most is that no late data lands in the month after the run. Evidence that would change my decision: the count of rows inserted with a business date inside the closed month after the report started, measured daily. If it is not zero, I would add an ingestion timestamp cutoff to the report, so a rerun with the same cutoff reproduces the same figures, and track the late rows separately.",
        ],
      },
    },
    "oral-session-windows": {
      opening: {
        Junior: "A page_views table has a user and a timestamp for each view. If 30 minutes of silence ends a visit, how do you group views into visits?",
        "Mid-level": "What event gap should start a new visit?",
        Senior: "page_views holds 50 billion events for 500 million users. How do you assign visit ids with a 30-minute inactivity gap, and how do you run it incrementally?",
      },
      answer: {
        Junior: [
          "Core idea: sort each user's views by time, compare each view with the one before it, mark a new visit when the gap is more than 30 minutes, and number the visits with a running sum of the marks. Query: WITH g AS (SELECT user_id, viewed_at, CASE WHEN viewed_at - LAG(viewed_at) OVER (PARTITION BY user_id ORDER BY viewed_at) > INTERVAL '30 minutes' THEN 1 ELSE 0 END AS new_visit FROM page_views) SELECT user_id, viewed_at, SUM(new_visit) OVER (PARTITION BY user_id ORDER BY viewed_at) AS visit FROM g;",
          "Example: views at 10:00, 10:10, 10:50 and 11:00 for one user. The gaps are 10, 40 and 10 minutes, so only the third view starts a new visit, and the visit numbers are 0, 0, 1, 1. The first view of a user has no earlier view, so LAG gives NULL and the CASE falls to 0.",
        ],
        "Mid-level": [
          "Core idea: gaps and islands with LAG and a running SUM. Define the boundary: a gap of more than 30 minutes starts a new visit, so exactly 30 minutes continues the visit. Add a tie-breaker, ORDER BY viewed_at, id, so two views at the same instant have a fixed order. Decide whether the visit's length ends at the last view or adds a trailing time.",
          "Counterexample: ordering by viewed_at only, with two views at 10:00. Their order is arbitrary, which does not change the visit number here but changes anything that depends on the first page of the visit. Cost: one sort per user and two window passes, O(n log n). With an index on (user_id, viewed_at) both windows run over a single ordered stream.",
        ],
        Senior: [
          "Core idea: the same LAG plus a running SUM, run incrementally. 50 billion events is too many to rerun daily, so process only new days and carry each user's last event time and last visit number in a state table. A new day's first event for a user starts a new visit if its gap from the last event time exceeds 30 minutes, and otherwise continues the stored visit. Over two years that is about 68 million events a day.",
          "Partition events by day and hash by user within the day, so one user's events stay together and a window never crosses workers. The state table has 500 million rows at about 40 bytes, 20 GB, and is updated once a day for the users who appeared. Validate that the incremental result matches a full recompute for a 1 percent user sample, and that no visit has an internal gap above 30 minutes.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: a user's views are at 10:00 and 10:30. The gap is exactly 30 minutes. With the rule more than 30 minutes, the second view continues the visit. With the rule 30 minutes or more, it starts a new visit. Pick one rule, write it down, and use it in the query, so that every user with a 30-minute gap is treated the same way.",
        ],
        "Mid-level": [
          "Two plausible rules are gap > 30 minutes and gap >= 30 minutes. They differ only for events exactly 30 minutes apart, which happen often with timers that fire every 30 minutes. I choose strict greater-than, because inactivity of 30 minutes means no event for more than 30 minutes, and I state it in the definition so analysts and the product agree. I add a test with a 30-minute gap.",
        ],
        Senior: [
          "The assumption that matters most is that timestamps have fine enough resolution. Evidence that would change my decision: the share of gaps that equal exactly 1,800 seconds, measured on a sample. If timestamps are rounded to the second and background jobs ping every 30 minutes, that share can be large, so the choice between the two rules changes visit counts by that much, and I would document the rule and version the definition.",
        ],
      },
    },
    "oral-join-semantics": {
      opening: {
        Junior: "customers has 3 rows and orders has orders for two of them. How does a LEFT JOIN from customers to orders behave, and what happens if you add a WHERE condition on an orders column?",
        "Mid-level": "How can a WHERE clause change a left join?",
        Senior: "A report left-joins 200 million customers to two billion orders and filters on order status in the WHERE clause. Why can that quietly change the result and the plan, and how do you write it correctly?",
      },
      answer: {
        Junior: [
          "Core idea: LEFT JOIN keeps every row of customers and fills the orders columns with NULL when nothing matches. Example: customers 1, 2 and 3, with orders only for 1 and 3. The join returns three rows, and customer 2 has NULL order columns. Now add WHERE o.status = 'paid'. For customer 2, NULL = 'paid' is unknown, so that row is removed.",
          "So the WHERE condition turned the LEFT JOIN into an inner join, and customer 2 disappeared. To keep customer 2, put the condition in the ON clause: LEFT JOIN orders AS o ON o.customer_id = c.id AND o.status = 'paid'. Now customers without paid orders still appear, with NULLs.",
        ],
        "Mid-level": [
          "Core idea: ON decides which rows match, and WHERE filters the joined result. A condition on the right table in WHERE removes the NULL-extended rows, so the left join behaves like an inner join. A condition on the left table is safe in either place. To find customers with no paid order, use a LEFT JOIN with the status test in ON and WHERE o.id IS NULL.",
          "Counterexample: customer 1 has a paid order, customer 2 has only a refunded order and customer 3 has none. WHERE o.status = 'paid' drops 2 and 3. The ON version returns all three customers, and with WHERE o.id IS NULL it returns exactly 2 and 3, the customers with no paid order. The join cost is the same, but the planner can no longer treat the WHERE form as an outer join.",
        ],
        Senior: [
          "Core idea: with the status test in WHERE, the planner knows the NULL-extended rows are dropped, so it rewrites the left join as an inner join. That changes the result, losing customers with no paid orders, and it changes the plan, since it may start from the orders side. Write the test in ON to keep the left join, so customers stay the preserved side and the right side is filtered before the join.",
          "Cost: 2 billion orders at 60 bytes is 120 GB. Expected plan for the ON version: a Hash Right Join that hashes the 200 million customers and probes with the filtered paid orders, using an index on orders(customer_id) WHERE status = 'paid' to shrink it. Validate with counts: the output must have at least as many rows as customers, 200 million, and the count of distinct customers must equal the customer count. If the output is smaller, the join was turned inner.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: customers 1, 2 and 3, with orders only for 1 and 3. After the left join, customer 2 has NULL in every orders column. A WHERE test on an orders column, such as o.status = 'paid', is unknown for NULL, so customer 2 is dropped, along with any customer whose orders are not paid. The rows that survive are exactly those with a matching paid order.",
        ],
        "Mid-level": [
          "Two plausible fixes are moving the predicate into ON, and wrapping the right side in a subquery that filters first and then joining to it. Both keep the unmatched left rows. ON is shorter, while the subquery is clearer when the right side needs several filters or aggregation. I choose ON for simple filters and the subquery when the right side is aggregated, and I test with a customer who has no matching order.",
        ],
        Senior: [
          "The assumption that matters most is that the right side's filter must not remove left rows. Evidence that would change my decision: the row-count check, comparing the output's distinct left keys with the left table's count, and EXPLAIN showing whether the join type became inner. If EXPLAIN shows an inner join or the counts drop by millions, the predicate sits in WHERE, and I would fix that before any index work.",
        ],
      },
    },
    "oral-data-correction": {
      opening: {
        Junior: "A table of orders contains some duplicate rows, and a daily revenue table was built from it. How would you correct the revenue after removing the duplicates?",
        "Mid-level": "How would you backfill a metric after correcting duplicate records?",
        Senior: "A 3 TB events table had duplicates for 90 days before a fix, and downstream daily tables hold 500 million rows. How do you correct them without downtime, and how do you prove the result?",
      },
      answer: {
        Junior: [
          "Core idea: rebuild the affected days from the cleaned data. First pick the key that defines a duplicate, such as order_id, and keep one row per key. Then recompute revenue for each affected day from those rows and replace the old values. Example: order 5 appears twice with amount 20, so its day showed 40 for it. After deduplication the day shows 20.",
          "Do it in a transaction, so readers see either the old or the new revenue and never a half-changed table. Compare totals before and after, and check that the difference equals the sum of the removed duplicate amounts. Keep the removed rows in a side table so you can undo the change.",
        ],
        "Mid-level": [
          "Core idea: define a deterministic duplicate key and a rule for which copy survives, then recompute only the affected days. Survivors: SELECT DISTINCT ON (order_id) * FROM orders ORDER BY order_id, loaded_at, id; Then rebuild the days with INSERT ... ON CONFLICT (day) DO UPDATE, or delete and insert inside one transaction. Reconcile: the new total equals the old total minus the duplicate amounts.",
          "Counterexample: removing duplicates by comparing all columns misses copies where one column, such as loaded_at, differs, so define the key on business identity. Cost: one pass over the affected days, not over the whole history. Write into a shadow table and swap, or freeze the days during the rebuild, so readers see a consistent table.",
        ],
        Senior: [
          "Core idea: backfill by partition, one day at a time, into a shadow table, then swap. If the table covers 365 days evenly, the 90 affected days hold about 3,000 GB x 90 / 365, roughly 740 GB. Rebuild each day with ROW_NUMBER over the business key partitioned by day and keep rn = 1, then compare the result with the old partition.",
          "Make each day an independent, idempotent job keyed by day, writing a deterministic result, so a rerun replaces the same rows and a crash loses at most one day. Run 8 days in parallel and swap each partition in with ATTACH PARTITION after validating it. Validate per day: new count + removed duplicates = old count, distinct keys unchanged, and the sum of amount reconciles to the source of truth. Keep the old partitions for 7 days for rollback.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the backfill for May 3 fails halfway and you run it again. If it only inserted rows, May 3 now has its rows twice. A safe version deletes the day's rows and inserts the new ones in one transaction, or updates by the day key, so running it twice gives the same result. Check by running it twice and comparing totals.",
        ],
        "Mid-level": [
          "Two plausible approaches are delete-and-insert for each day in one transaction, and an upsert with ON CONFLICT on the day key. Delete-and-insert is simple, and an upsert takes no table-wide delete and touches only the changed keys, while delete-and-insert also removes keys that should no longer exist, which a plain upsert leaves behind. Both work if the key is deterministic, so a rerun writes the same values. I choose the upsert when readers query live and delete-and-insert on a shadow table, and I log the run id.",
        ],
        Senior: [
          "The assumption that matters most is that the job's output depends only on its inputs and the day key. Evidence that would change my decision: running a day twice and comparing a checksum of the output, such as an md5 over the ordered rows, which must match. If the job reads now() or a changing upstream table, the rerun differs, so I would pass a fixed as-of timestamp and record the source snapshot used.",
        ],
      },
    },
  },
};
