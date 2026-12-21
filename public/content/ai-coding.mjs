// Level-specific openings and model answers for AI coding.
export default {
  complete: true,
  practical: {
    "errors-that-vanish": {
      opening: {
        Junior: "An assistant wrapped a payment lookup in try and catch, and the catch returns null for any error. The lookup should return null only when the payment id does not exist. With a store that holds p1, looking up p1 should return its record and looking up nope should return null.",
        "Mid-level": "A generated change wraps a payment lookup in a try block that returns an empty result on any failure, so outages look like missing records. Write the test that exposes it and direct a revision.",
        Senior: "A generated change wraps a payment lookup in a try block that returns an empty result on any failure, so outages look like missing records. The service makes 2,000 lookups a second, callers treat an empty result as no payment and may charge again, and a database outage must be visible. Write the test that exposes it and direct a revision.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: change only findPayment so that it returns null when the store reports that the id does not exist, and lets every other error reach the caller. Do not add logging that hides the error and add no dependencies. Minimal failing example: a fake store that throws a connection error. The current code returns null, which says the payment does not exist. The expected result is that the connection error reaches the caller.",
          "Inputs to check on the patch: p1 in a fake store that holds p1 must return its record, and nope must return null, which is the accepted case. The fake store that throws a timeout must make findPayment throw, which is the rejected case, and the caller must never see null. Run these before reading the code, then read the diff for an empty catch block, a catch that returns a default, or a changed test.",
        ],
        "Mid-level": [
          "Bounded request: change findPayment and its tests only, and keep every signature. Define two normal outcomes: found, and not found when the store answers with no row. Any other failure is thrown as a PaymentLookupError that keeps the original cause. Add no retries yet. Independent regression checks, written by hand: a store with no row gives not found, a store that throws a timeout makes the call throw, and a store that returns a malformed row also throws, and in no case does the call return an empty result for an error.",
          "A second check at the caller: a charge handler must not run when the lookup throws, so the charge count stays 0. Changes to reject in review: a catch that returns an empty result, a catch that logs and continues, a catch of the broadest error type, or a test edited to expect null on failure. Reject a patch that only logs the error, because callers cannot read logs.",
        ],
        Senior: [
          "Held-out evaluation set: 1,000 recorded lookups with known outcomes, 900 found and 100 truly missing, plus injected faults such as timeouts, connection resets and malformed rows, kept out of the assistant’s prompt. The pass condition is that 0 faults are reported as not found. Operational failure to include: a 5-minute database outage at 2,000 lookups a second affects 600,000 lookups. If all of them return empty, up to 600,000 callers could believe no payment exists, and some may charge again.",
          "Release criteria: 0 faults reported as not found on the held-out set, and a staging run where the store fails every call for 60 seconds, which must raise the error rate to 100 percent while the not-found rate stays flat. Canary on 5 percent of traffic for 24 hours with not-found and error counted separately, and alert if errors exceed 0.5 percent for 5 minutes.",
          "Rollback criteria: the not-found rate more than doubles its 7-day baseline, or any duplicate charge appears. Rollback is the feature flag. Callers must treat a thrown error as unknown and retry with the same idempotency key, never as no payment. Validate afterwards by comparing the nightly count of not-found results with the count of ids that are really missing in the database.",
        ],
      },
    },
    "an-option-that-does-nothing": {
      opening: {
        Junior: "An assistant wrote client.get(url, { timeout: 2 }) and says slow calls now fail after 2 seconds. The project pins HTTP client version 1.4.0, and the assistant described the behavior of a newer version. A server that waits 10 seconds before replying should make the call fail after about 2 seconds.",
        "Mid-level": "An assistant sets a timeout option that the installed version of an HTTP client ignores, so slow calls still hang. Show how you verify the call against the version in use and test it.",
        Senior: "An assistant sets a timeout option that the installed version of an HTTP client ignores, so slow calls still hang. The service makes 3,000 outbound calls a second through a wrapper shared by 12 services, and a hanging call holds a worker. Show how you verify the call against the version in use and test it.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: show where version 1.4.0 documents the timeout option, quoting the installed package’s own type definitions or changelog and not the latest documentation, and change only this one call. Minimal failing example: a local server that accepts the connection and waits 10 seconds before it replies. If the option is ignored, the call returns after about 10 seconds. The expected result is a timeout error after about 2 seconds.",
          "Accepted input: the same call against a server that replies in 100 milliseconds must return the body. Rejected input: the 10-second server must raise a timeout error in under 3 seconds. Measure elapsed time in the test and do not rely on the assistant’s claim. If 1.4.0 does not support the option, find the mechanism it does support, such as an abort signal or a socket setting, or make an upgrade a separate reviewed change.",
        ],
        "Mid-level": [
          "Bounded request: verify against the version in the lockfile, not the one the assistant remembers. Read the installed package’s own source or type definitions for the option name and its unit, seconds or milliseconds. Then write tests with a deliberately slow local server on 127.0.0.1: one that accepts the connection and sends nothing for 10 seconds, and one that sends headers and then stalls the body, because many timeouts cover only connection setup.",
          "Independent regression checks: the silent server must fail within 1.5 times the configured timeout, the stalled body must fail too, and a fast server must succeed. A further check passes an unknown option name and expects an error or a type failure, so that an ignored option cannot hide. Changes to reject in review: a test that mocks the client, which proves nothing about the real library, a test that sleeps and passes either way, and a claim that cites documentation for another version.",
        ],
        Senior: [
          "Held-out evaluation set: slow-server scenarios the assistant never sees, run against the exact lockfile version on the target runtime image: a stalled connection, stalled headers, a stalled body, and a server that sends one byte a second, which defeats an idle timeout but not a total deadline. At 3,000 calls a second, a pool of 500 workers is exhausted in about a sixth of a second once calls hang, so one ignored option can stop 12 services.",
          "Release criteria: all four scenarios fail within 1.5 times the total deadline, the deadline covers the whole call and not only idle time, and one shared contract test in the wrapper repository runs these scenarios in CI and again on every dependency upgrade. Canary on 5 percent of traffic for 24 hours, with the p99 duration of failed calls under the deadline plus 200 milliseconds.",
          "Rollback criteria: worker pool use above 80 percent for 5 minutes, or any call that lasts longer than twice the deadline. Rollback is a flag back to the previous wrapper version. Monitor the count of timeout errors per dependency and the in-flight call count, and alert on in-flight calls rising while throughput falls, which is the signature of hanging calls.",
        ],
      },
    },
    "partial-workflow-creation": {
      opening: {
        Junior: "An assistant wrote a script that creates one parent ticket and then five child tickets through an API. It stopped after the third child because of a timeout, and running it again creates a second parent.",
        "Mid-level": "A generated client creates a parent ticket and five children. It times out after child three. Plan a safe resume.",
        Senior: "A generated client creates a parent ticket and five children. It times out after child three. About 40 batches run at once, the API allows 10 requests per second per token, and a duplicate ticket pages a human. Plan a safe resume.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: give every ticket a stable key built from the batch id, such as batch-17/parent and batch-17/child-1, and create a ticket only when no ticket with that key exists. Minimal failing example: a fake API with a call log. Run the script with a failure injected after child 3, then run it again. The current script ends with 2 parents. The expected result is 1 parent and 5 children.",
          "Accepted input: the second run creates only child 4 and child 5, which is 2 create calls. Rejected input: a create for a key that already exists with a different title is refused as a conflict and creates nothing. Check the fake API’s ticket list directly after each run.",
        ],
        "Mid-level": [
          "Bounded request: change only the run function, keep the API client, and look up existing tickets by key before every create. Independent regression checks: inject a failure after each of the 6 calls in turn, run the script twice for each, and assert the final state is always 1 parent and 5 children with no duplicates. Add a check that a timeout whose request really succeeded is found by the key lookup on the second run.",
          "Change to reject in review: matching existing tickets by title text. Titles can be edited or can collide between batches, so the script would skip a ticket it should create, or reuse the wrong one. Also reject a patch that deletes all tickets of the batch and starts again, since that destroys any work already done on them.",
        ],
        Senior: [
          "Held-out evaluation set: 500 recorded batches with failures injected at random positions, duplicate responses and one lost response each, kept away from the assistant. The pass condition is 0 duplicate keys and all 6 tickets present after at most 2 runs. Operational failure: 40 batches of 6 calls resumed together make 240 calls, which at 10 per second is 24 seconds of throttling, so the client must back off on 429 and not loop.",
          "Release criteria: 0 duplicates in the 500 batches, resume success of at least 99 percent in the canary, and canary on 10 batches per hour for 24 hours. Rollback criteria: any duplicate key found by a scan, a resume success below 95 percent over 1 hour, or more than 5 percent of calls throttled for 10 minutes. Rollback is to pause the client behind a flag and run a cleanup job that lists keys with a count above 1.",
        ],
      },
    },
    "timezone-surprise": {
      opening: {
        Junior: "An assistant wrote a daily reminder that fires at 01:30 local time. On the night clocks go back one hour, 01:30 happens twice and the reminder fires twice.",
        "Mid-level": "A generated reminder fires twice when local clocks move backward. Give the assistant a precise product contract and failing fixtures.",
        Senior: "A generated reminder fires twice when local clocks move backward. There are 20,000 reminders in 30 time zones, and a country can change its daylight rules with short notice. Give the assistant a precise product contract and failing fixtures.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: fire once per local calendar day at 01:30, use the zone database and never add 24 hours, and when 01:30 occurs twice fire at the first one. Minimal failing example: zone America/New_York on 2026-11-01. 01:30 EDT is 05:30 UTC and 01:30 EST is 06:30 UTC. The current code fires at both. The expected result is one fire at 05:30 UTC.",
          "Accepted input: on 2026-11-02 the reminder fires once, at 06:30 UTC after the change. Rejected input: the zone name “Mars/Base” must be refused with an error that names the zone, and no reminder is created. Check the fire instants in UTC by hand, not by calling the same library function the patch uses.",
        ],
        "Mid-level": [
          "Bounded request: change only nextFire(zone, localTime, after), keep the scheduler, and say what happens at both kinds of change. Contract: on a day with a repeated time, fire once at the first occurrence. On a day where the time does not exist, fire at the first valid instant after it. For America/New_York on 2026-03-08 that makes 02:30 fire at 03:00 EDT, 07:00 UTC. Independent fixtures, computed by hand: a normal day, the repeated hour, the missing hour, and a zone with a 30-minute shift.",
          "Change to reject in review: a patch that stores a UTC timestamp and adds 86,400 seconds each day. It is correct on most days and one hour off after each change, which the normal-day fixture never shows. Also reject any patch that special-cases the date 2026-11-01 instead of using the zone rules.",
        ],
        Senior: [
          "Held-out evaluation set: every offset transition for 30 zones over 5 years, up to about 300 transitions, plus 20,000 generated reminders with times near each change, never shown to the assistant. The oracle is a table of expected UTC instants prepared from the zone database. Operational failure: a host runs an older zone database than the legislated change, so reminders fire an hour off for one country until the database is updated.",
          "Release criteria: 0 duplicate fires and 0 missed fires on the held-out set, then 7 days in shadow mode with every difference explained, then canary on 1,000 of the 20,000 reminders. Rollback criteria: any duplicate fire, more than 2 missed fires per 20,000, or any fire more than 60 seconds from the expected instant. Add an alert when the host’s zone data is more than 30 days older than the published release, and roll back by switching to the previous scheduler.",
        ],
      },
    },
    "a-misleading-benchmark": {
      opening: {
        Junior: "An assistant says its new parser is twice as fast. Its benchmark parses the same 1 KB string 1,000 times and reports 5 microseconds a call for the new parser and 10 for the old one.",
        "Mid-level": "An assistant claims a parser is twice as fast. Its benchmark repeatedly parses the same warmed input. Design a representative performance comparison.",
        Senior: "An assistant claims a parser is twice as fast. Its benchmark repeatedly parses the same warmed input. The parser handles 8,000 requests per second with inputs from 100 bytes to 5 MB, and a tail latency regression would breach a 200 ms limit. Design a representative performance comparison.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: benchmark both parsers on at least 100 different real inputs of varied sizes, check that both return identical output before timing, discard the first runs as warm-up, and report the median and the spread. Minimal failing example: on the same 1 KB string the new parser takes 5 microseconds and the old one 10. On a 100 KB input the new parser takes 900 and the old one 700, so the claim is false for large inputs.",
          "Accepted input: for the 1 KB string both parsers return the same tokens, so its timing counts. Rejected input: a quoted field with a comma, where the new parser returns a different token list. A speed claim on that input is rejected until the outputs match. Check outputs first, then timing.",
        ],
        "Mid-level": [
          "Bounded request: write the benchmark harness only and leave both parsers unchanged. Draw inputs from a sample of real sizes, alternate old and new in the run order to cancel drift, run each 30 times, and report the median and the interquartile range for each size bucket. Independent correctness check: compare outputs on 1,000 inputs before any timing, and fail the benchmark on the first difference.",
          "Change to reject in review: a harness that drops the slowest runs and reports the minimum of five. The minimum hides the variance and the slow cases that users see. Also reject a harness that compares different input files for the two parsers, or times the output formatting instead of the parse.",
        ],
        Senior: [
          "Held-out evaluation set: 10,000 inputs sampled from production traffic, with the real size distribution, never shown to the assistant. Compare median, p99 and peak memory. Operational failure: the new parser allocates 3 times as much memory, so garbage collection pauses stretch, and the mean improves while the p99 gets worse. A mean on one warmed input would never show it.",
          "Release criteria: median latency at least 20 percent better, p99 no more than 5 percent worse, and peak memory no more than 10 percent higher on the held-out set. Canary on 5 percent of traffic for 24 hours. Rollback criteria: p99 up by more than 10 percent for 15 minutes, error rate above 0.1 percent, or any request that reaches 200 ms because of parse time. Rollback is switching the flag back to the old parser.",
        ],
      },
    },
    "a-leaky-migration": {
      opening: {
        Junior: "An assistant wrote a migration that makes the phone column of a users table NOT NULL. Some old services still insert rows with a null phone. A test database has 3 rows, and one has a null phone.",
        "Mid-level": "A suggested schema migration makes an optional field mandatory before old writers stop sending null. Design a compatible rollout.",
        Senior: "A suggested schema migration makes an optional field mandatory before old writers stop sending null. The table has 50 million rows, 6 services write to it, and the database replicates to a standby that must stay within 10 seconds. Design a compatible rollout.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: do it in three steps. First backfill the null phones with an empty-string marker or a real value, then deploy writers that always send a phone, and only then add the NOT NULL constraint. Minimal failing example: apply the assistant’s migration to the 3-row table. It fails on the row with the null phone, and if it did succeed an old writer’s insert with a null phone would then fail.",
          "Accepted input: after the three steps, an insert with phone 123 succeeds. Rejected input: an insert with a null phone after step 3 must fail with a constraint error. Check both with the old writer’s real insert statement, and check that the null count query returns 0 before step 3.",
        ],
        "Mid-level": [
          "Bounded request: split the work into three separate migrations. Step 1 adds a default and backfills nulls in batches of 1,000 rows. Step 2 is the deploy of the writers, not a migration. Step 3 adds NOT NULL only if the null count is 0. Independent checks: run the old writer fixture and the new writer fixture against the schema after each step, and run a query that counts nulls before step 3 and fails the migration when it is not 0.",
          "Change to reject in review: a migration that deletes the rows with a null phone so the constraint can be added. It silently destroys customer data. Also reject a single statement that adds the constraint with a default on a large table inside one long transaction, since it can hold a lock while writers wait.",
        ],
        Senior: [
          "Held-out evaluation set: a copy of production-shaped data with 50 million rows, including rows with nulls, empty strings and very long values, and recorded insert traffic from all 6 services, kept from the assistant. Backfilling 50,000,000 rows in batches of 1,000 is 50,000 batches, and a 100 ms pause between batches alone is 5,000 seconds, about 83 minutes. Operational failure: backfill raises replication lag past 10 seconds, and the job must slow down on its own.",
          "Release criteria: 0 null phones for 24 hours, 0 insert statements from old writers in that period according to a counter, and replication lag under 10 seconds during the backfill. Run step 3 in a low-traffic window. Rollback criteria: write error rate above 0.5 percent for 5 minutes, or lag above 30 seconds for 5 minutes. Rollback is dropping the constraint, which is a quick change, and pausing the backfill job.",
        ],
      },
    },
    "review-a-csv-import": {
      opening: {
        Junior: "An assistant wrote a CSV reader that splits the file on newlines and each line on commas. A name such as “Lee, Ann” is quoted in the file and contains a comma.",
        "Mid-level": "Generated code splits input on commas and newlines. Ask for a fix that handles quoted fields, malformed rows, and large files.",
        Senior: "Generated code splits input on commas and newlines. Partners upload files up to 5 GB with byte-order marks and Windows line endings, 300 files arrive per day, and one bad row must not discard 3 hours of work. Ask for a fix that handles quoted fields, malformed rows, and large files.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: parse quoted fields, so a comma or newline inside quotes belongs to the field, and a doubled quote means one quote character. Report a bad row with its row number. Minimal failing example: the line 1,“Lee, Ann” must give the 2 fields 1 and Lee, Ann. The assistant’s code gives 3 fields.",
          "Accepted input: the line 2,Bo gives the 2 fields 2 and Bo. Rejected input: a row with an opening quote that never closes must produce an error that names the row, and must not swallow the rest of the file as one field. Check both with a real parse call and print the field lists.",
        ],
        "Mid-level": [
          "Bounded request: replace only the reader function, read the input as a stream one row at a time, and keep the output shape. Independent regression checks, written by hand: a quoted newline in a field, a doubled quote, a trailing empty field, a row with the wrong number of fields reported with its row number, and a file of 1 million rows that must run with memory that stays flat.",
          "Change to reject in review: a regular expression that splits on commas not inside quotes. It passes the comma fixture and fails on an embedded newline or a doubled quote. Also reject a version that reads the whole file into one string before parsing, because it breaks on large files and hides the problem in small tests.",
        ],
        Senior: [
          "Held-out evaluation set: 200 real-shaped partner files, from 1 KB to 2 GB, with byte-order marks, CRLF endings, ragged rows and invalid quotes, with expected parsed output from a trusted reference parser. The assistant never sees them. Operational failure: a 5 GB file has one bad row at row 40 million, and the importer aborts after 3 hours with nothing saved.",
          "Release criteria: 0 differences from the reference on the 200 files, peak memory under 50 MB at any file size, a throughput of at least 50 MB per second so that 2 GB takes about 40 seconds, and up to 1,000 bad rows reported without aborting. Canary on 5 percent of the 300 daily files for 3 days. Rollback criteria: import failure rate above 1 percent, or peak memory above 200 MB. Rollback is routing new files to the old importer, with the bad-row report kept.",
        ],
      },
    },
    "prove-a-pagination-fix": {
      opening: {
        Junior: "An assistant changed a list endpoint from page numbers to a cursor that is the created time of the last record. The page size is 2, and records b and c share the same created time.",
        "Mid-level": "An assistant replaced offset pagination with a timestamp cursor. Records sharing a timestamp now disappear. Direct a minimal repair.",
        Senior: "An assistant replaced offset pagination with a timestamp cursor. Records sharing a timestamp now disappear. A bulk import can write 100,000 rows in one second, lists reach 1 million rows, and the page size is 100. Direct a minimal repair.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: order by created time and then by id, and make the cursor hold both values. Change nothing else. Minimal failing example: records a at t1, b and c at t2, d at t3, with page size 2. Page 1 returns a and b with cursor t2. The next page asks for created after t2, returns d, and c is lost. The expected pages are a, b and then c, d.",
          "Accepted input: walking the list returns [a, b] then [c, d], each record once. Rejected input: a cursor that is malformed or was altered must return a 400 error, not an empty page. Check the walk against the fixture’s full list of 4 ids.",
        ],
        "Mid-level": [
          "Bounded request: change the query and the cursor encoding only, keep the endpoint shape, and use a compound ordering of created time and id. Independent regression checks: a tie fixture with 5 records sharing one timestamp and page size 2, walked to the end and compared with the full list. A second fixture inserts a record between two page requests, and no record may appear twice or be skipped.",
          "Change to reject in review: changing the comparison from greater than to greater than or equal, which repeats the last record, followed by removing duplicates on the client. It hides the defect for small pages and breaks when 100 records share a timestamp. Also reject raising the page size to hide ties.",
        ],
        Senior: [
          "Held-out evaluation set: 1,000 recorded list walks from production-shaped data with heavy ties, including a bulk import of 100,000 rows with one timestamp, never shown to the assistant. The oracle is the full ordered id list, and each walk must return exactly those ids once. Operational failure: a missing compound index makes each page scan the table, and p99 goes from 20 ms to 2 seconds.",
          "Release criteria: 1,000 of 1,000 walks match, a walk of a 1,000,000-row list returns exactly 1,000,000 distinct ids, and p99 page latency is at most 50 ms with the index in place. Canary on 5 percent of traffic for 24 hours. Rollback criteria: any mismatch in a sampled audit of 1,000 walks, or p99 above 100 ms for 10 minutes. Keep the offset endpoint behind a flag for 14 days so rollback is a switch.",
        ],
      },
    },
    "a-flaky-clock-test": {
      opening: {
        Junior: "An assistant wrote a test that starts an operation with a 1 second timeout, sleeps for 1.1 seconds, and expects a timeout error. It fails about 1 run in 20 on a slow build machine.",
        "Mid-level": "A generated timeout test sleeps for one second and sometimes fails on CI. Guide a deterministic replacement.",
        Senior: "A generated timeout test sleeps for one second and sometimes fails on CI. The suite has 600 such tests, CI machines run at up to 25 percent of normal CPU, and production timers read the wall clock. Guide a deterministic replacement.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: give the code an injected clock, and let the test move that clock by hand, with no real sleeping. Minimal failing example with a fake clock: start an operation at time 0 with a timeout of 1,000 ms. Advance the clock to 999 and the operation is still pending. Advance to 1,000 and it ends with a timeout error.",
          "Accepted input: advancing to 999 ms must not produce an error. Rejected input: advancing to 1,000 ms must produce one, so the boundary is exact. Run the test 100 times in a row. It must pass every time, and it must finish in a few milliseconds instead of a second.",
        ],
        "Mid-level": [
          "Bounded request: change the timeout code to read an injected clock and scheduler, keep its public interface, and keep exactly one integration test that uses the real clock with a generous bound. Independent checks: the timeout at 999, 1,000 and 1,001 ms, two overlapping operations with different timeouts, and an operation that finishes at 500 ms and never times out later.",
          "Change to reject in review: raising the sleep to 3 seconds, or configuring the test runner to rerun a failed test up to 3 times. Both hide the race instead of removing it, make the suite slower or less honest, and let the next real failure through as noise.",
        ],
        Senior: [
          "Held-out evaluation set: run each of the 600 tests 1,000 times under CPU limited to 25 percent, with a scheduler that adds random delays. The assistant never sees this load profile. Operational failure: production timers use the wall clock, and a time correction of 2 seconds fires every pending timeout at once, so ten thousand operations can fail together.",
          "Release criteria: 0 failures in 600,000 runs under the limited CPU, suite time down by at least the sum of the sleeps, and a monotonic clock in production timers. After merge, the flake rate must be at most 0.1 percent over 2,000 CI runs, which allows at most 2 failures. Rollback criteria: more than 2 flakes in 2,000 runs, or a production timeout rate that moves by more than 5 percent in 24 hours. Rollback is reverting the clock change in the timer module.",
        ],
      },
    },
    "unbounded-parallelism": {
      opening: {
        Junior: "An assistant wrote an importer that sends one request per row, all at once. A file with 10 rows works, but with 1,000 rows the downstream API answers 429 for many of them. The API allows 10 requests at a time.",
        "Mid-level": "A generated importer starts one request per row. At ten thousand rows the downstream API throttles it. Specify the patch and checks.",
        Senior: "A generated importer starts one request per row. Files reach 100,000 rows, the API allows 10 requests in flight at about 50 ms each, and it can be down for minutes. Specify the patch and checks.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: send at most 10 requests at a time, wait for the Retry-After value when the API answers 429, and keep the function signature. Minimal failing example: a fake API rejects the 11th simultaneous request. With 25 rows the current importer gets 15 rejections. The expected result is 0 rejections and all 25 rows delivered once.",
          "Accepted input: a file of 25 valid rows ends with 25 rows delivered. Rejected input: row 7 is invalid and the API answers 400. It must be recorded as failed with its row number and not retried, and the other 24 rows must still be delivered. Check the fake API’s own log of concurrent calls.",
        ],
        "Mid-level": [
          "Bounded request: add a concurrency limit parameter with a default of 8, keep results in input order, and make retry delays come from the response. Independent regression checks: the fake API records the maximum number of simultaneous requests, which must not exceed the limit. A 429 with a Retry-After of 2 seconds must cause a wait of at least 2 seconds on a fake clock. A failure in one row must be reported with its row number.",
          "Change to reject in review: a retry loop with no delay and a retry count of 20. It turns a throttled burst into 20 times the load. A fixed 100 ms sleep between requests is also a rejection, since it slows every file and still bursts when many importers run together.",
        ],
        Senior: [
          "Held-out evaluation set: 10 recorded import files from 1,000 to 100,000 rows, replayed against a fake API with the real limits, including a 5-minute outage and random 429 responses. The assistant does not see them. At 10 in flight and 50 ms per request, 100,000 rows take 100,000 / 10 × 0.05 = 500 seconds, about 8.3 minutes. Operational failure: the API is down for 5 minutes and a retry backlog must not grow without bound.",
          "Release criteria: peak in-flight requests at most 10, a 429 rate below 0.1 percent of requests, and a throughput of at least 100 rows per second, since 10 in flight at 50 ms gives about 200. Canary on one tenant for 24 hours. Rollback criteria: a 429 rate above 1 percent for 5 minutes, or throughput under 100 rows per second for 10 minutes. A circuit breaker pauses the importer after 50 consecutive failures, and rollback is switching the tenant to the previous importer.",
        ],
      },
    },
    "logs-with-sensitive-fields": {
      opening: {
        Junior: "An assistant changed a request logger to write the whole request body as text. A login request has the fields user, password and requestId, and the password appears in the log line.",
        "Mid-level": "A generated logging change serializes an entire request. Design tests and a revision that preserve debugging context.",
        Senior: "A generated logging change serializes an entire request. The service handles 20,000 requests per second, bodies average 2 KB, and requests contain nested card and address fields. Design tests and a revision that preserve debugging context.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: log only an allowlist of fields, which here are user and requestId, and nothing else from the body. Minimal failing example: the body has user bo, password s3cret-test and requestId r1. The current log line contains s3cret-test. The expected line contains user bo and requestId r1 and no password.",
          "Accepted input: a request with requestId r1 logs a line that contains r1, so a support engineer can still find it. Rejected input: the password value must never appear in any log line, even when the request fails and the error path logs the body. Search the captured log text for the fake password value after both a good and a failing request.",
        ],
        "Mid-level": [
          "Bounded request: replace the serializer with an allowlist and change nothing else. Independent regression checks: a nested card number field, an array of objects with a token inside, a request that fails validation, and an error thrown while logging. For each, the fake sensitive values must be absent and the correlation id must still be present. The assistant’s own fixtures must not be the only checks.",
          "Change to reject in review: a denylist of the words password and token. It passes the first fixture and misses cardNumber, pwd, authorization and any field added next month. Also reject a patch that masks values with asterisks but still logs their length, or that logs the whole object when the allowlist is empty.",
        ],
        Senior: [
          "Held-out evaluation set: 1,000 recorded request shapes with unique canary strings planted in 40 sensitive fields each, with nested and renamed fields, never shown to the assistant. Run them through the service and search all logs for the canaries. Operational failure: whole-body logging at 20,000 requests per second and 2 KB is 40 MB per second, about 3.5 TB per day, which would exhaust the log pipeline.",
          "Release criteria: 0 canaries found in the logs of the 1,000 requests, at most 300 bytes logged per request, which is 6 MB per second, about 520 GB per day, and the correlation id present in at least 99.9 percent of lines. Canary on 5 percent of traffic, with a live scan for known patterns. Rollback criteria: any canary or card-like pattern in production logs, or ingestion above 10 MB per second. Rollback means turning body logging off entirely, never returning to full bodies.",
        ],
      },
    },
    "incomplete-cancellation": {
      opening: {
        Junior: "An assistant wrote a search box that sends a request for every keystroke and shows the last response that arrives. Typing ab sends a and then ab, and the answer for a arrives after the answer for ab.",
        "Mid-level": "A generated search component can show a stale result after a newer request completes. Reproduce the race and propose a patch.",
        Senior: "A generated search component can show a stale result after a newer request completes. It serves 30,000 sessions per hour, about 5 percent of responses arrive out of order, and slow responses take up to 5 seconds. Reproduce the race and propose a patch.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: show only the response that belongs to the latest query, and ignore any older response that arrives later. Minimal failing example: a fake network answers the request for ab first and the request for a second. The screen currently shows the results for a. The expected screen shows the results for ab.",
          "Accepted input: a single query with one response shows that response. Rejected input: a late response for an older query must be ignored and must not change the screen. Run the fake network in both arrival orders and read the final screen text each time.",
        ],
        "Mid-level": [
          "Bounded request: give every request an increasing id, accept a response only when its id equals the latest, and abort the older request. Keep the component’s props. Independent regression checks: responses in reverse order, an error from an older request that must not replace newer results, and a component that is removed while a request is still in flight and must not update the screen.",
          "Change to reject in review: debouncing the input by 300 ms as the only fix. It makes the race rarer and leaves it possible whenever a response takes longer than the delay. Also reject a patch that clears the results on every keystroke, because it removes the stale display and the useful display together.",
        ],
        Senior: [
          "Held-out evaluation set: 500 recorded typing sessions with real timings, including 5 percent with out-of-order responses and a few with 5-second responses, replayed through a fake network without the assistant seeing them. The pass condition is 0 stale screens. Operational failure: slow queries still run on the server after the user types on, which adds load, so aborts should reach the server as well.",
          "Release criteria: 0 stale screens in 500 sessions, then a canary on 5 percent of sessions for 24 hours with fewer than 1 stale-result report per 10,000 sessions. Rollback criteria: client error rate above 0.5 percent, p95 time to results more than 10 percent worse, or server load from searches up by more than 15 percent. Rollback is switching the flag back to the previous component, while the request ids stay in place.",
        ],
      },
    },
    "repair-rating-aggregate": {
      opening: {
        Junior: "An assistant computes a film’s new average as (oldAverage + newRating) / 2 each time a review arrives. Ratings 2, 4 and 5 arrive in that order.",
        "Mid-level": "An assistant proposes updating a film’s average with (oldAverage + newRating) / 2 on every submission. Reviews can be created, edited, and deleted. Write the implementation brief and fixtures you would use to evaluate the next patch.",
        Senior: "An assistant proposes updating a film’s average with (oldAverage + newRating) / 2 on every submission. Reviews can be created, edited, and deleted. The catalog has 20,000 films with up to 50,000 reviews each, requests are retried by clients, and the average is cached. Write the implementation brief and fixtures you would use to evaluate the next patch.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: compute the average from a sum and a count, with one rating per reviewer and film, and keep the existing function names. Minimal failing example: ratings 2, 4 and 5. The assistant’s formula gives 2, then 3, then 4. The true average is 11/3, about 3.67, so the last value is wrong.",
          "Accepted input: ratings 2, 4 and 5 give 2, 3 and then 11/3. Rejected input: a rating of 0 or 6 is refused with an error, and the sum and the count do not change. Check the two cases by calling the function and reading both stored values, not only the printed average.",
        ],
        "Mid-level": [
          "Brief: require one rating per reviewer and film, and compute the average from persisted reviews or update the sum and the count in one transaction. An edit replaces one contribution, a delete removes one, and a film with no reviews has a null average. Independent fixtures written by hand: create 2, 4 and 5 for 11/3, edit the 2 to 5 for 14/3, delete one 5 for 9/2, and delete the last two for a null average.",
          "Add a check that a retried create with the same reviewer id leaves the count at 3. Change to reject in review: a patch that treats an edit as a new create, so the count grows on every edit, or one that stores the average as a rounded number and then updates it, which drifts. Compare against a scan of the stored reviews.",
        ],
        Senior: [
          "Held-out evaluation set: event logs for 20,000 films with creates, edits, deletes and client retries, never shown to the assistant. The oracle is a full recompute of each film’s average from its final stored reviews. Operational failure: a client retry applies a create twice, or two edits race, so the cached count drifts away from the stored reviews, and a film with 50,000 reviews shows a wrong average.",
          "Release criteria: 0 mismatches over the 20,000 films, a nightly recompute that finds fewer than 1 mismatching film per 10,000 in a 48-hour canary on 5 percent of traffic, and p99 write latency within 20 percent of today. Rollback criteria: a mismatch rate above 0.1 percent, which is 20 films, or p99 write latency up more than 20 percent for 10 minutes. Rollback is the flag to the old path plus a job that recomputes every cached aggregate from reviews.",
        ],
      },
    },
    "refund-retry-repair": {
      opening: {
        Junior: "A refund endpoint times out after the payment processor accepts a refund. An assistant adds a retry with a new request id. Refunds are whole cents, and one order can be refunded once for its full amount.",
        "Mid-level": "A refund endpoint times out after the processor accepts a refund. An assistant adds an unconditional retry with a new request ID. Write an implementation brief and test plan that prevents duplicate refunds while preserving legitimate retries.",
        Senior: "A refund endpoint times out after the processor accepts a refund. An assistant adds an unconditional retry with a new request ID. About 2,000 refunds run per hour, about 0.5 percent of calls time out, and a duplicate refund costs real money. Write an implementation brief and test plan that prevents duplicate refunds while preserving legitimate retries.",
      },
      answer: {
        Junior: [
          "Instruction to the assistant: create one refund record per order with a request key, reuse that key on every attempt, and treat a timeout as pending, not failed. Minimal failing example: a fake processor records a refund for order o1 and drops its response. The assistant’s retry sends a new id, and the processor now holds 2 refunds. The expected number is 1.",
          "Accepted input: once the processor gives a definite answer that nothing was done, such as a decline, mark that attempt failed on the same refund record and retry with a new attempt key derived from the record, for example o1/attempt-2. That is safe because the earlier attempt is known to have had no effect, and exactly one refund is created. Keep reusing the same key only when the outcome is unknown, such as a timeout or a lost response. Rejected input: a second refund for order o1 with a different amount is refused as a conflict. Check the fake processor’s own refund list.",
        ],
        "Mid-level": [
          "Brief: store a refund intent keyed by the business operation, send the same processor idempotency key on every attempt, keep timeouts in a PENDING state and reconcile them against the processor, and reject a different amount for the same intent. Test plan: a fake processor that records the first refund and drops its response, a retry, a concurrent retry from two workers, and an application restart between the attempts. Assert one processor effect.",
          "Legitimate retries must still work: a definite no-effect failure, such as a decline or a processor error code that says nothing was done, allows a new attempt with a new attempt key recorded on the same intent, and the same key is reused only for unknown outcomes. Change to reject in review: a patch that retries an unknown outcome with a fresh id, or one that checks a local flag set only after the response arrives, since the response is exactly what was lost.",
        ],
        Senior: [
          "Held-out evaluation set: 1,000 recorded timeout scenarios from a sandbox, each with ground truth about whether the processor applied the refund, covering lost responses, late successes, declines and restarts. The assistant does not see them. At 2,000 refunds per hour and 0.5 percent timeouts, about 10 outcomes per hour are unknown, so the reconciler must settle each one without a second refund.",
          "Release criteria: 0 duplicate refunds in the 1,000 scenarios, canary on 5 percent of refunds for 48 hours or at least 2,000 refunds, whichever is longer, the oldest unknown outcome under 15 minutes, and a 100 percent daily match with the processor’s report. Rollback criteria: any duplicate refund, an unknown outcome older than 30 minutes, or an error rate above 2 percent for 10 minutes. Rollback means queue refunds as pending and stop calling the processor, not restoring the unconditional retry.",
        ],
      },
    },
  },
  oral: {
    "oral-reproducing-a-bug": {
      opening: {
        Junior: "You have a bug in a small function and want an assistant to fix it. What should you give it before you ask?",
        "Mid-level": "What evidence would you give a coding assistant before asking for a fix?",
        Senior: "What evidence would you give a coding assistant before asking for a fix to a bug that appears in 0.3 percent of 2 million daily requests and only in production?",
      },
      answer: {
        Junior: [
          "Core idea: give the smallest case that fails, the result you expect, and the result you get. Add the one function or file that is involved, and say what must not change. Example: average([2, 4]) returns 3 but average([]) crashes. The assistant gets that input, the expected value 0 or an error, and the instruction to change only average.",
          "Without a failing case the assistant guesses, and a guess can look right and fix the wrong thing. Scope: one function and one failing example. Limit: if you cannot reproduce the bug yet, ask the assistant to help add logging, not to fix it.",
        ],
        "Mid-level": [
          "Core idea: evidence has four parts: a minimal failing test, the exact error or wrong output, the relevant code and its callers, and the boundaries of the change, such as files it may edit. The failing test is the contract. Verification: the test fails before the patch and passes after, and a second test for a nearby case that already passed still passes.",
          "Rejection criteria: a patch that edits the test to make it pass, changes files outside the stated scope, or adds a special case for the exact failing value. A good brief also states what a correct fix is not, for example not catching and ignoring the error.",
        ],
        Senior: [
          "At 0.3 percent of 2 million requests, the bug appears about 6,000 times a day, so there is plenty of evidence, but it is spread across traffic. Collect 20 to 50 failing request records with identifiers removed, the error text, and the input shape that they share. Build a minimal reproduction from them, and keep another 50 failing records out of the prompt as a held-out check.",
          "Verification: the reproduction fails before the patch and passes after, and the held-out 50 records pass. Rejection criteria: a fix that only passes the records shown to the assistant. Release with a canary on 5 percent of traffic and compare the failure rate to 0.3 percent, rolling back if it does not fall below 0.1 percent within a day or if errors of another kind rise.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the failing test says average of an empty list must return 0. Before the patch it crashes with a division by zero. After the patch it returns 0, which is the original failure fixed. I then run the test for [2, 4], which gives 3 both before and after, to confirm the fix did not change normal behavior.",
        ],
        "Mid-level": [
          "Two plausible proofs are that the new test passes, or that the original failing input in the real system now works. The test is fast and repeatable, but it can be wrong about the real input. The real input proves the production path but is hard to repeat. I choose both: the test first as the gate, and the real input once in a staging run to confirm the test describes the real failure.",
        ],
        Senior: [
          "The assumption that matters most is that the minimal reproduction represents the real failure. The evidence that would change my decision is the held-out failing records: if even 5 of 50 still fail after the patch, the reproduction captured only one of several causes, and I would split the work into one fix per cause instead of accepting a partial fix.",
        ],
      },
    },
    "oral-confident-explanations": {
      opening: {
        Junior: "An assistant says its fix works because it moved a check before a loop. What is the first thing you would do to check that claim?",
        "Mid-level": "An assistant explains confidently why its fix works. How would you check the explanation?",
        Senior: "An assistant explains confidently why its fix to a flaky test works, and 40 other tests share the same code. How would you check the explanation before merging, and what would you tell the assistant not to change?",
      },
      answer: {
        Junior: [
          "Core idea: an explanation is a claim, and only a run shows whether it is true. Scope: one failing case. Run the test that failed before the change and confirm it failed for the reason the assistant gives, then run it after the change and read the result yourself. Example: the assistant says moving a check before the loop fixed an off-by-one. Print the loop bound in the failing run and see whether that value was the one that went wrong.",
          "Verification: ask the assistant to name one input that would prove its explanation wrong, then run that input. Limit: a passing test shows that the symptom is gone, not that the stated cause was the real one, so write down what you ran and what you saw.",
        ],
        "Mid-level": [
          "Core idea: treat the explanation as a hypothesis with a prediction. If the assistant is right about the cause, a specific input must fail before the change and pass after it, and a neighbouring input that should be unaffected must behave the same. Verification: run the failing case with the fix removed, then with the fix applied, then the neighbouring input. Scope: the changed function and its tests, not the whole suite.",
          "Rejection criteria: an explanation that names no observable difference, a fix that passes only after a test is edited, or a cause stated without the output that shows it. Compare reading the code to confirm the explanation with running it. Reading is quick but shares the assistant’s blind spots, while a run is slower and tells the truth. Record what was executed and what it showed in the review note.",
        ],
        Senior: [
          "With 40 tests sharing the code, a confident but wrong explanation can pass the one test and break the others later, so ask for evidence at three levels. The original failure is reproduced and tied to the stated cause by a log line or trace. The fixed test passes 50 runs in a row. The 40 dependent tests pass unchanged. Tell the assistant not to edit tests, timeouts or retry settings as part of the fix, and record only checked claims in the commit message.",
          "Verification: if the test failed 1 run in 10 before, 50 clean runs after the change would happen by chance only about 0.5 percent of the time, since 0.9 to the power 50 is about 0.005, so 50 runs is real evidence. Rejection criteria: a fix that adds a sleep or a retry. Merge only with the evidence attached, and revert if the failure returns, because that means the stated cause was incomplete.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the assistant says the test passes because the loop now stops one step earlier, but the test still fails on input 3. Believe the run. Print the loop bound for input 3, see that it is 4 and not 3, and tell the assistant the observed value. The explanation is discarded and the fix is reworked from that output.",
        ],
        "Mid-level": [
          "Two plausible answers are to trust the explanation and look for a bad test, or to trust the test and treat the explanation as wrong. An explanation is an argument and a test is an observation. I first check the test for a mistake, such as a wrong expected value or a stale fixture, which takes a few minutes. If the test is sound, I discard the explanation and debug from the failing output, because an observation can be inspected.",
        ],
        Senior: [
          "The assumption that matters most is that the failing test reflects the real requirement. The evidence that would change my decision is the original bug report or a production log. If the report agrees with the explanation and the test asserts something the requirement never stated, I fix the test, with the requirement owner’s agreement. Otherwise the test wins and the explanation goes.",
        ],
      },
    },
    "oral-sharing-context-safely": {
      opening: {
        Junior: "You want an assistant’s help with a bug in a service that talks to a database. Name two kinds of information you would not paste into the conversation.",
        "Mid-level": "What would you keep out of the context you give an assistant?",
        Senior: "A team of 30 engineers will give an assistant access to a repository for daily work. What would you keep out of the context it receives, and how would you enforce that beyond asking people to be careful?",
      },
      answer: {
        Junior: [
          "Core idea: give the assistant only what it needs to see the problem. Keep out secrets such as passwords, tokens and private keys, and personal data such as customer names, emails and card numbers. Example: to debug a failing query, paste the query and a made-up row such as user 1 with a@example.test, not a copy of a production row. Limit: internal host names and customer lists can be sensitive too, so ask first when you are unsure.",
          "Verification: before you send, search the text for long random strings, for an equals sign followed by a value, and for at signs. Replace each hit with a labelled placeholder such as TOKEN_1, and keep a private note of what it stood for.",
        ],
        "Mid-level": [
          "Core idea: classify what the context could contain and decide per class. Keep out secrets and credentials, personal and customer data, details of an unfixed vulnerability, and anything a contract forbids sharing. Substitute redacted fixtures: realistic records with invented values that keep the shape, so the assistant can still reproduce the bug. Scope: prompts, pasted logs, attached files and the repository files it reads.",
          "Verification: scan the outgoing text and every change the assistant proposes with a secret scanner and a pattern check for emails and card numbers, and read the diff for a fixture that is really production data. Compare redacting by hand with an automatic filter. Hand redaction is accurate but slow and inconsistent, and a filter is consistent but misses unusual formats, so use the filter as a gate and a person for the last read.",
        ],
        Senior: [
          "For 30 engineers, asking people to be careful is not a control, so enforce it. Keep out secrets, production data, customer identifiers and a deny list of paths such as environment files and key stores. Give the assistant a working copy that holds only fixtures, run a secret scanner on the context before it leaves the machine, and make sure its environment has no real credentials, so there is nothing to leak.",
          "Verification: plant 20 canary values, such as fake keys with a recognisable prefix, in the places that must stay hidden, and check weekly that none appears in outgoing text or proposed changes. Scan every outgoing change in CI and block on any hit. Pilot with one team for two weeks with fewer than 5 percent of blocks being false positives. Roll back a rule that blocks legitimate work for more than a day, and treat a real leak as an incident: rotate the value first, then investigate.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the assistant proposes a change to a config file. Before accepting it, search the diff for the word password and for any long string of letters and digits, and open each hit. If a line such as token = abc123xyz appears, replace it with a reference to an environment variable and confirm the old value is not left in any file of the change.",
        ],
        "Mid-level": [
          "Two plausible checks are a pattern scanner and a manual read of the diff. A scanner is fast and runs every time, but it misses values with an unusual shape. A read catches meaning, such as a real customer’s email used as a fixture, but readers tire and skip lines. I choose both: the scanner blocks the push, and a person reads only the lines that touch fixtures, configuration and logging.",
        ],
        Senior: [
          "The assumption that matters most is that the scanner sees every outgoing path, not only commits. The evidence that would change my decision is a canary test: if a planted fake key sent through a prompt, a log paste or an attached file gets through even once, the control has a gap, and I would add a check on that path. Nothing real needs rotating, because the canary was fake.",
        ],
      },
    },
    "oral-notification-repair": {
      opening: {
        Junior: "Users receive the same notification twice. An assistant wrote a fix. How would you test that the fix works?",
        "Mid-level": "How would you test a generated fix for duplicate notifications?",
        Senior: "How would you test a generated fix for duplicate notifications when 5 million notifications go out per day, events are delivered at least once, and retries happen across several servers?",
      },
      answer: {
        Junior: [
          "Core idea: reproduce the duplicate first, then show it is gone. Scope: one notification type. Example: send the event for order 7 twice, as a queue can do after a timeout, and count messages at a fake recipient. Before the fix the count is 2, and after the fix it should be 1.",
          "Then check that a different event for order 7 still sends, so the fix does not hide real notifications. Limit: this test shows a duplicate event is dropped, not that all causes of duplicates are fixed.",
        ],
        "Mid-level": [
          "Core idea: define event identity, then test that identical events collapse and distinct ones do not. The identity is something like the order id, the event type and the event’s own id. Verification: deliver the same event twice and expect one notification, deliver two different events for the same order and expect two, and restart the service between the two deliveries.",
          "Rejection criteria: a fix that deduplicates by user and message text only, which drops a legitimate second message of the same text, or a fix kept in memory that fails on restart or on a second server. Compare a stored deduplication table with a unique constraint on event id: the constraint is atomic and survives restarts.",
        ],
        Senior: [
          "At 5 million notifications a day, about 58 per second on average, a deduplication store must handle that rate and remember events at least as long as redelivery can happen, say 24 hours, which is 5 million keys at about 50 bytes, 250 MB. Hold back 1,000 recorded redelivery scenarios as the check, with concurrent duplicates arriving on different servers.",
          "Verification: 0 duplicate sends and 0 wrongly dropped notifications across the held-out scenarios. Release on 5 percent of traffic for 24 hours, and compare duplicates reported by users with the baseline. Roll back if the dropped-notification rate exceeds 0.01 percent, which is 500 per day, or if the deduplication store’s p99 latency exceeds 20 ms, by turning the flag off.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: two events for order 7, event e1 confirmed and event e2 shipped, arrive. They have different event ids, so both notifications go out. Then e1 is delivered a second time by the queue and is dropped because its id is already stored. The recipient ends with exactly 2 messages, one for each real event.",
        ],
        "Mid-level": [
          "Two plausible tests separate the cases: identity by event id, or identity by content. The id is exact but needs the producer to supply one. Content comparison works without ids but treats two real events with the same text as duplicates. I choose the event id, and fall back to content plus a time window only where no id exists, flagging that case as weaker.",
        ],
        Senior: [
          "The assumption that matters most is that every producer sets a stable event id on retries. The evidence that would change my decision is a count of events with a missing or changing id: if more than 0.1 percent of events have none, or the same event appears with 2 ids, then id-based deduplication would miss them, and I would fix the producers before trusting the patch.",
        ],
      },
    },
    "oral-api-compatibility": {
      opening: {
        Junior: "An assistant is asked to repair a bug in an API that other programs already call. What rules would you give it?",
        "Mid-level": "What contract would you give an assistant repairing an existing API?",
        Senior: "What contract would you give an assistant repairing an existing API that 150 programs call, where upgrades roll out over six weeks and some callers send fields the server has never documented?",
      },
      answer: {
        Junior: [
          "Core idea: tell the assistant what must not change. Names of calls, the fields in responses, error codes and ordering stay the same, and only the buggy behavior changes. Scope: the one call with the bug. Example: if getUser returns name and email today, the repaired version still returns both, with the same names.",
          "Ask for a failing test for the bug, and check that the old tests still pass without edits. Limit: a change in a default value or an error code counts as a break even if the call signature is the same.",
        ],
        "Mid-level": [
          "Core idea: pin the observable behavior, not only the types. The contract lists request fields, response fields, error codes, ordering and defaults that stay as they are. Verification: the existing tests pass unchanged, a recorded request from a real caller returns the same response apart from the repaired part, and one test fails before the fix and passes after.",
          "Rejection criteria: removed or renamed fields, a changed error code, a tighter validation that rejects what callers send today, or edits to old tests. A change can pass every unit test and still break a caller that depends on the order of results, which only a real caller’s recorded requests will show.",
        ],
        Senior: [
          "With 150 callers and a six-week rollout, old and new servers run at once, so the repaired API must accept old requests and tolerate unknown fields in both directions. The contract: no removed fields, no new required fields, and a documented behavior change only for the bug. Hold back 10,000 recorded production requests from the assistant and replay them against old and new builds.",
          "Verification: responses match except in the repaired case, with every difference explained. Release by canary on 5 percent of traffic for 24 hours, and watch client error rates by caller. Roll back if any caller’s error rate rises by more than 0.5 percentage points, or if replay differences outside the repair exceed 0.1 percent, by routing to the previous build.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the API returns users sorted by id, and a caller shows the first user as the oldest account. The assistant’s repair changes the sort to name. The types are unchanged and unit tests pass, but that caller now shows the wrong user. Replaying the caller’s recorded request and comparing the first result would show it at once.",
        ],
        "Mid-level": [
          "Two plausible checks are a unit test of the repaired call, or a replay of recorded real requests. The unit test is fast and precise about the bug. The replay finds unwritten expectations such as ordering. I choose both: the unit test as the gate for the repair, and the replay as the gate for unintended differences, with every difference reviewed by a person.",
        ],
        Senior: [
          "The assumption that matters most is that the recorded requests cover the ways that callers use the API. The evidence that would change my decision is a comparison between logged call shapes and the recorded set: if more than 1 percent of production calls use a field or order not present in any recorded request, I would add them before trusting the replay.",
        ],
      },
    },
    "oral-route-selection": {
      opening: {
        Junior: "An assistant changed how keys are assigned to servers with consistent hashing. How would you check that the change is sound?",
        "Mid-level": "How would you assess an assistant-generated consistent hashing change?",
        Senior: "How would you assess an assistant-generated consistent hashing change for a cache of 20 servers and 500 million keys, where adding a server must not empty the cache?",
      },
      answer: {
        Junior: [
          "Core idea: check that keys spread evenly and that adding a server moves few keys. Scope: the assignment function. Example: with 100,000 keys on 10 servers, each server should hold about 10,000. Adding an eleventh should move about 1 key in 11, roughly 9,091, to the new server, and leave the others where they were.",
          "A simple modulo scheme fails the second test, because most keys move. Limit: a smooth spread also needs the same key to always map to the same server when nothing changes, so check that too.",
        ],
        "Mid-level": [
          "Core idea: measure balance and movement, not only that it runs. Verification with a fixed set of 100,000 keys: the load of each server should stay close to the average, and adding one server to 10 should move about 1/11, 9.1 percent, of keys, while modulo hashing would move about 10/11, 90.9 percent. Run the same check when a server is removed.",
          "Rejection criteria: a change that moves more than about twice the ideal share of keys, a result that depends on server order or on process-specific hash seeds, or a test that checks only one key. Compare virtual nodes with a plain ring: virtual nodes improve balance but cost memory and lookup time, so tune their number by measurement.",
        ],
        Senior: [
          "At 20 servers, adding one should move about 1/21, 4.8 percent, of 500 million keys, roughly 24 million, and a modulo scheme would move about 20/21, 95 percent, nearly 476 million, so the miss rate would spike. Hold back a recorded sample of 1 million real keys and the real membership change history to evaluate movement and balance.",
          "Verification: the busiest server within 10 percent of the mean load, movement within 1.5 times the ideal share, and the same assignment on every host. Release by adding one server to a single cluster first, and watch hit rate. Roll back if the hit rate falls more than 5 percentage points for 15 minutes or the busiest server exceeds 130 percent of the mean, by restoring the previous ring.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: take 100,000 keys on 10 servers and record each key’s server. Add an eleventh and assign again. Count the keys whose server changed. With a sound ring this is near 9,091, and every moved key moved to the new server. With modulo hashing it is near 90,909, and keys move between old servers too, which is the sign of a bad design.",
        ],
        "Mid-level": [
          "Two plausible measurements are the share of keys moved, or the destination of the moved keys. The share shows the size of the disruption. The destination shows whether movement is only toward the new server, which is the defining property. I choose both, with the share against the ideal 1/(n+1) and a check that no key moves between two old servers.",
        ],
        Senior: [
          "The assumption that matters most is that my sample keys look like production keys. The evidence that would change my decision is a comparison of hash bucket counts for the sample and for a day of production traffic: if some bucket holds more than twice its share in production, a hot key set exists, and balance of keys alone would not predict balance of load.",
        ],
      },
    },
    "oral-evaluation-leakage": {
      opening: {
        Junior: "Why should the examples that you use to grade an assistant’s code not appear in the prompt that asks it to write the code?",
        "Mid-level": "Why keep examples out of the implementation prompt?",
        Senior: "Why keep examples out of the implementation prompt when a team of 8 grades assistant output against 2,000 labeled cases that are also used to improve the prompt?",
      },
      answer: {
        Junior: [
          "Core idea: if the grading examples are in the prompt, the assistant can write code that just returns those answers. A pass then tells you the assistant copied, not that the code works. Scope: keep a separate set for grading. Example: give the assistant 3 sample cases to explain the task, and grade on 20 different cases.",
          "The hidden cases show whether the code works for inputs nobody described. Limit: if you reuse the hidden cases many times while fixing the prompt, they slowly become known too, so refresh them.",
        ],
        "Mid-level": [
          "Core idea: split examples into three sets: a few shown in the prompt, a development set used while iterating, and a held-out set used once per release. The held-out set must not be visible to the assistant or to whoever tunes the prompt. Verification: compare the score on the shown and development sets with the score on the held-out set.",
          "Rejection criteria: code with special cases for the exact example values, a large gap between development and held-out scores, or lookup tables of known answers. Compare random held-out cases with cases chosen to differ in shape from the shown ones: random cases test average quality, and shifted cases test whether the code generalizes.",
        ],
        Senior: [
          "With 2,000 labeled cases, a split of 200 for development and 1,800 held out sounds safe, but every reuse of the held-out cases while tuning leaks them. Reserve 500 cases that are never used while tuning, and refresh 100 of them after every 5 prompt changes. Operational failure: the prompt is tuned until the dev score hits 99 percent while the held-out score stays at 80 percent.",
          "Release criteria: a held-out score within 3 points of the dev score, and at least 95 percent on the held-out set. A gap above 5 points blocks release. After release, sample 200 production cases a week for labeling, and roll back to the previous prompt if the production score falls more than 5 points below the held-out score for two weeks.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the prompt shows that input 3 gives 9 and input 4 gives 16. The assistant writes code with a lookup for 3 and 4 and returns 0 otherwise. It passes the examples in the prompt. On the held-out input 5, which should give 25, it returns 0. The failure on the hidden case shows it never learned squaring.",
        ],
        "Mid-level": [
          "Two plausible signs of memorization are a big gap between seen and unseen scores, or code that contains the example values literally. The gap is a statistical signal and works on any output. The literal values are direct evidence but are easy to disguise. I choose the gap as the main test, with a search for the literals as a cheap second check, and a person reads any code where either fires.",
        ],
        Senior: [
          "The assumption that matters most is that held-out cases are drawn from the same distribution as real use and are not seen in tuning. The evidence that would change my decision is a gap check: if the score on the held-out set is more than 5 points above the score on fresh production samples, the held-out set is too easy or has leaked, and I would replace it.",
        ],
      },
    },
    "oral-reconciliation": {
      opening: {
        Junior: "An assistant is asked to write code that matches the entries of two ledgers. Which rules would you tell it must always hold?",
        "Mid-level": "Which invariants would you give an assistant reconciling two ledgers?",
        Senior: "Which invariants would you give an assistant reconciling two ledgers with 20 million entries each, where entries from the other system can arrive a day late and amounts are in cents?",
      },
      answer: {
        Junior: [
          "Core idea: give the assistant rules that are always true. Every entry is matched once or reported as unmatched, nothing is dropped, and the total of matched amounts is the same on both sides. Scope: one day of entries. Example: ledger A has 100 and 250 cents, ledger B has 250 and 100, so both match and each side totals 350.",
          "An entry matching two entries on the other side is a bug. Limit: matching by amount alone is unsafe when two entries have the same amount, so also use an id or a date.",
        ],
        "Mid-level": [
          "Core idea: invariants are conservation and uniqueness. Each entry appears in exactly one of matched, pending or error, and the sum of all entries on each side equals the sum of its matched and unmatched parts. Amounts are integers in cents, never floating-point numbers. Verification: random ledgers with known matches, where the expected result is built independently of the matching code.",
          "Rejection criteria: code that deletes unmatched entries, matches one entry twice, or rounds amounts. Compare matching by a shared reference with matching by amount and date. The reference is exact when it exists, and the fallback needs a rule for duplicates, such as pairing in order and flagging ambiguous groups for a person.",
        ],
        Senior: [
          "At 20 million entries per side, matching must be linear: hash by reference, and group by amount and date for the rest. Invariants for the assistant: matched plus pending plus error equals the input count on each side, and the matched totals are equal. Hold back a generated ledger pair with 1 million entries and known injected errors, 0.5 percent missing, 0.1 percent duplicated, and some late arrivals.",
          "Release criteria: all invariants hold on the held-out pair, the known 5,000 missing entries are all reported, and runtime for 20 million entries is under 10 minutes. Run in shadow beside the current process for 7 days. Roll back if the unexplained difference between the old and new results is above 0.01 percent of entries, which is 2,000, by keeping the old process as the system of record.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: ledger A has a payment of 500 cents on Monday and ledger B has no match yet. Tomorrow B’s file arrives with the 500. Today the entry is pending, not wrong, and it is not counted as an error. Tomorrow it is matched to the same A entry and moves from pending to matched, and the totals still balance on both days.",
        ],
        "Mid-level": [
          "Two plausible policies are to hold unmatched entries as pending for a fixed window, or to report them as errors straight away. Reporting at once is simple but floods people with false alarms. A pending window cuts noise but risks hiding a real loss. I choose a pending window of 2 days, matching the delay we expect, and an alert on any entry older than that.",
        ],
        Senior: [
          "The assumption that matters most is that delays are bounded, so a 2-day window covers almost all late entries. The evidence that would change my decision is the age distribution of entries that did match late: if more than 0.1 percent arrive after 2 days, I would lengthen the window, or add a second review state, instead of calling them errors.",
        ],
      },
    },
    "oral-dependency-changes": {
      opening: {
        Junior: "An assistant upgrades a library in your project and fixes the code that no longer compiles. What would make you reject the change?",
        "Mid-level": "What would make you reject a generated dependency upgrade?",
        Senior: "What would make you reject a generated dependency upgrade in a service with 300 direct and transitive dependencies, 12,000 tests, and a release every day?",
      },
      answer: {
        Junior: [
          "Core idea: reject the change if it does more than the upgrade, or if you cannot tell what changed. Scope: one library at one version. Example: the diff should be the version number plus small edits for renamed calls. It should not contain unrelated rewrites, new libraries or a changed test file.",
          "Run the tests before and after. Reject the change if the tests pass only because the assistant weakened or removed them. Limit: passing tests show only what the tests cover, so read the release notes for changed behavior too.",
        ],
        "Mid-level": [
          "Core idea: an upgrade should be a small, explainable diff with evidence. Scope: the dependency, its lockfile entry and the calls that changed. Verification: read the changelog for breaking changes, run the whole suite before and after, and add a test that exercises a behavior the release notes say changed, such as a default value or a parsing rule.",
          "Rejection criteria: edited or deleted tests, a lockfile that pulls in extra packages, pinned versions that moved without reason, or a license change. Types can stay identical while behavior shifts, so a fixture with real input and an exact expected output is the guard. Compare upgrading one major version at a time with jumping three at once: one at a time costs more steps but isolates each break.",
        ],
        Senior: [
          "With 300 dependencies, a generated upgrade can change transitive packages that nobody reviews, so require the lockfile diff and a list of every package whose version moved. Hold back a set of 200 recorded production inputs with outputs from the current version and compare them with the new version’s outputs. Any difference needs an explanation.",
          "Release criteria: the suite of 12,000 tests unchanged and green, 0 unexplained differences in the 200 recorded cases, no new vulnerable package in a scan, and a canary on 5 percent of traffic for 24 hours. Roll back if the error rate rises by 0.2 percentage points or p99 latency by 10 percent, by deploying the previous lockfile, which the daily release process can do within an hour.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: a date library keeps the same function name and types, but the new version rounds half-minutes down instead of up. A fixture that formats 10:00:30 and expects exactly 10:01 passes before the upgrade and fails after. The type system would not notice, so I keep a few exact-output fixtures for the dependencies whose behavior my code relies on.",
        ],
        "Mid-level": [
          "Two plausible fixtures are a golden file of real outputs, or a small set of hand-written edge cases. A golden file covers a lot of real behavior but is hard to read when it differs. Hand-written cases are clear but cover only what I thought of. I choose hand-written cases for the behaviors I rely on, plus a golden file of 200 real cases for the difference check.",
        ],
        Senior: [
          "The assumption that matters most is that my fixtures cover the behavior I rely on in this library. The evidence that would change my decision is a list of the library functions my code calls, compared with what the fixtures exercise: if a function used in production has no fixture and is mentioned in the changelog, I would add a fixture or hold the upgrade.",
        ],
      },
    },
    "oral-test-oracles": {
      opening: {
        Junior: "An assistant wrote a function. How can you check it is right without writing a test that repeats the function’s own steps?",
        "Mid-level": "How can you validate an implementation without copying its logic into the test?",
        Senior: "How can you validate an implementation of a ranking function over 10 million items, when the result must match a reference to the exact order and the fast version uses a complicated heap?",
      },
      answer: {
        Junior: [
          "Core idea: use an oracle, a source of the right answer that does not share the code’s logic. Hand-computed examples are the simplest. Scope: a few cases. Example: for a function that returns the top 2 of [5, 1, 9, 3], the right answer is [9, 5], and I know that without running anything.",
          "Do not compute the expected value with the same formula as the code, because a shared mistake then agrees with itself. Limit: hand examples are few, so add properties, such as the result having 2 items that are no smaller than every other item.",
        ],
        "Mid-level": [
          "Core idea: three kinds of oracle. Hand-worked examples for known cases, properties that must always hold, such as the output being sorted and a permutation of the input, and a slow, obviously correct reference implementation compared on random inputs. Verification: run the fast code and the reference on 10,000 random inputs and compare the results exactly.",
          "Rejection criteria: tests that call the function under test to build their own expected value, snapshots of the assistant’s current output, and properties so weak that a wrong result passes. Compare property tests with a reference: properties are cheap and catch broad errors, while a reference catches exact ones but costs a second implementation.",
        ],
        Senior: [
          "At 10 million items the reference can be a full sort at O(n log n), about 2.3 × 10^8 comparisons, which runs in seconds and is easy to trust. Compare the heap version with it on 1,000 random inputs of 10 to 100,000 items, plus edge cases such as all equal scores, 1 item and 2 items, and ties that must keep a stable order. Hold back the inputs and the reference from the assistant.",
          "Verification: 0 differences over the 1,000 inputs and a throughput gain of at least 3 times at 10 million items to justify the complexity. Release behind a flag, comparing both versions on 1 percent of live requests for 24 hours. Roll back on any difference in the ordering, or if p99 latency rises by 10 percent, by switching the flag to the sort-based version.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the reference is a full sort, which is slow and obvious. For 100 random lists I run the fast heap version and the sort, take the first 3 items of each, and compare. They agree. Then I try a list where every score is 7, and I compare the order of the ids as well, which is where a heap often differs from a stable sort.",
        ],
        "Mid-level": [
          "Two plausible uses are a slow reference in tests only, or a slow reference run beside the fast one in production. In tests it is cheap and exhaustive. In production it checks real data and costs time. I choose the tests for every change, and sampling 1 percent of live requests for the first day after a release, to catch inputs the tests never had.",
        ],
        Senior: [
          "The assumption that matters most is that the slow reference is itself correct. The evidence that would change my decision is a second check of the reference against hand-worked cases and against a different implementation, for example a different language library. If the two references ever disagree on even 1 in 10,000 cases, I would find out why before judging the fast version.",
        ],
      },
    },
    "oral-scope-control": {
      opening: {
        Junior: "An assistant produced one large change that touches 40 files. How would you break it into smaller pieces?",
        "Mid-level": "How would you split a large assistant-generated refactor?",
        Senior: "How would you split a large assistant-generated refactor of 400 files and 25,000 changed lines in a service that deploys daily and has 8 engineers on call?",
      },
      answer: {
        Junior: [
          "Core idea: split by purpose, so each piece can be understood, tested and undone on its own. Scope: one reason per change. Example: first only renames with no behavior change, then the new function with its tests, then switching callers one group at a time. A reviewer can read 100 lines but not 4,000.",
          "Run the tests after each piece. Limit: some changes depend on others, so keep the order so that every step leaves the code working.",
        ],
        "Mid-level": [
          "Core idea: each piece must pass tests alone and be revertible alone. A typical order is a pure move or rename, then the new code unused, then a switch of callers in groups, then the deletion of the old code. Verification: the full suite passes at every step, and the behavior-changing steps carry new tests written before the assistant’s code.",
          "Rejection criteria: a piece that mixes a rename with a logic change, a piece with no tests that can fail, or one that breaks the build until the next piece lands. Compare one large reviewed change with many small ones: the large one saves coordination but hides defects, and small ones cost more reviews and catch problems earlier.",
        ],
        Senior: [
          "At 25,000 changed lines, a careful review at about 200 lines per hour takes 125 hours, so a single change is unreviewable. Split into about 50 pieces of at most 500 lines each, with a rule that a piece is either mechanical, checked by a tool or by a tests-only diff, or behavioral, with a new test. Hold back a replay of 10,000 production requests as a behavior check for each group of callers.",
          "Release criteria: each piece has green tests, 0 differences in the replay, and ships behind a flag or alone, one per day. Canary on 5 percent for a few hours per behavioral piece. Roll back a piece on an error-rate rise of 0.2 percentage points or any replay difference, by reverting that single piece, which is possible because no piece depends on a later one.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the refactor renames getUser to fetchUser in 40 files. That is one piece that a tool can check, and the tests pass the same as before. The next piece changes how fetchUser handles a missing user and has its own test. If the second piece fails in production, I revert only it, and the rename can stay.",
        ],
        "Mid-level": [
          "Two plausible checkpoints are the tests passing after each piece, or a replay of recorded requests. The tests are quick and run on every piece, but check only what is covered. The replay checks real behavior but takes longer to run. I choose the tests for every piece and the replay for each behavioral piece, since a rename cannot change behavior if the tool and the tests agree.",
        ],
        Senior: [
          "The assumption that matters most is that a piece called mechanical really changes no behavior. The evidence that would change my decision is the replay or a tool check on the piece: if a rename touches generated code, strings in configuration, or reflection, a difference may appear, and I would treat that piece as behavioral and test it as such.",
        ],
      },
    },
    "oral-flaky-tests": {
      opening: {
        Junior: "A test sometimes fails, and an assistant suggests making its timeout longer. What would you find out before accepting that?",
        "Mid-level": "What evidence would you collect before accepting a generated timeout increase?",
        Senior: "What evidence would you collect before accepting a generated timeout increase in a suite of 5,000 tests, where about 1 in 200 runs fails and CI machines vary a lot in speed?",
      },
      answer: {
        Junior: [
          "Core idea: find out why the test is slow or failing before changing a number. Run it 50 times and count the failures. Look at the time taken in passing and failing runs. Scope: one test. Example: if it passes in 2 seconds and fails at the 5 second limit only on slow machines, a longer limit might hide a real slowness problem.",
          "A longer timeout is acceptable only if the work really can take that long. Limit: a bigger number makes the test slower to fail, and it does not fix a race between two steps.",
        ],
        "Mid-level": [
          "Core idea: collect the failure rate over at least 100 runs, the duration of each run, the machine, and whether the failure is a timeout or a wrong result. If durations form two groups, there is a race or a cache effect. If they spread smoothly with machine speed, the work is slow. Verification: after any change, rerun 100 times and compare.",
          "Rejection criteria: a longer timeout with no data, a retry-on-failure setting that hides the failures, or a sleep that waits for a condition instead of checking it. Compare raising the limit with controlling the clock: the clock removes the dependence on speed, and the limit only moves it.",
        ],
        Senior: [
          "At 1 failure in 200 runs across 5,000 tests, a suite run has about 25 failures on average if every test were equally flaky, which would make nearly every run red. In practice a few tests cause most failures, so sort tests by failure count over 1,000 runs and look at the top 20. Hold back an unseen stress profile of CPU limited to 25 percent.",
          "Verification: after the fix, 0 failures in 1,000 runs under the stress profile for each changed test. Release criteria: suite flake rate at most 0.1 percent over 2,000 runs, which is at most 2 failures, and the run time not worse by more than 5 percent. Roll back if flakes exceed that, by reverting the change to the single test, and keep a quarantine list with an owner and a 14-day expiry.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the test starts a job with a 1 second timeout, sleeps for 1.1 seconds, and expects a timeout. I replace the real clock with a fake one. The job starts at time 0, I move the clock to 999 ms and see no timeout, and to 1,000 ms and see the timeout. The test then takes a few milliseconds and gives the same result on every run.",
        ],
        "Mid-level": [
          "Two plausible ways to reproduce are to slow the machine down, for example by limiting its CPU to 25 percent, or to control the clock and scheduler directly. Slowing finds real races but is still random and can need many runs. Controlling time makes the failure happen on the first run. I choose the fake clock for the fix and the CPU-limited stress run as the check that nothing else remains.",
        ],
        Senior: [
          "The assumption that matters most is that the timing in the test is the real cause of the failure. The evidence that would change my decision is the result under a fake clock: if the test still fails once time is controlled, the cause lies elsewhere, such as shared state between tests or test order, and I would run the test alone and in random order to find it.",
        ],
      },
    },
  },
};
