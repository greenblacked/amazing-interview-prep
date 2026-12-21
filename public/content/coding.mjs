// Level-specific openings and model answers for Coding.
export default {
  complete: true,
  practical: {
    "distinct-deployment-suffix": {
      opening: {
        Junior: "Given two build identifiers of at most 20 characters each, return the shortest substring of the first that does not occur in the second. Take the earliest start on ties, and return an empty string if every substring occurs. For abcab and bcad the answer is ab. Write the brute-force version.",
        "Mid-level": "Given two build identifiers, return the shortest contiguous substring of the first that never occurs in the second. Break ties by earliest index. Both identifiers can be 2,000 characters long, so a cubic scan is too slow.",
        Senior: "Given two build identifiers of up to ten million characters each, return the shortest substring of the first that never occurs in the second, with the earliest start on ties. Quadratic time is out and the process has about 1 GB of memory. Say what you index and why the answer is correct.",
      },
      answer: {
        Junior: [
          "Approach: try lengths 1, 2, 3 and so on. For each length, slide a window across the first identifier from left to right and check whether the window text occurs in the second with a substring search. The first absent window is the answer, which gives the shortest length and the earliest start together. Example: abcab against bcad. Every single letter occurs in bcad. For length 2, ab at index 0 is absent, so the answer is ab.",
          "Cost: there are O(n²) candidate windows and each substring search can take O(n·m) time, so the baseline is far too slow for large inputs but fine at 20 characters. Edge cases: if the first identifier is empty or occurs inside the second, return an empty string. If the second is empty, every single letter is absent, so the answer is the first character of the first identifier.",
        ],
        "Mid-level": [
          "Approach: for each start i in the first identifier, compute the longest prefix of the suffix starting at i that occurs somewhere in the second. Call it len. The shortest absent substring starting at i has length len+1, valid only when i+len is still inside the first identifier. Compute len with a table where lcp[i][j] is 0 if the letters differ and 1 plus lcp[i+1][j+1] if they match, taking the maximum over j. Keep only two rows. Choose the smallest len+1 and the earliest i on ties.",
          "A tempting shortcut is to test only prefixes of the first identifier. For a = ab and b = a, the prefix ab is absent, but the single letter b is absent too and is shorter. Cost: O(n·m) time, about 4 million steps at 2,000 characters, and O(m) auxiliary space for two rows plus O(n) for the stored lengths. Edge cases: an empty first identifier, an identifier that contains no absent substring, and a second identifier that is empty.",
        ],
        Senior: [
          "Approach: build a suffix automaton of the second identifier, then stream the first identifier through it. After each position e, keep c(e), the length of the longest suffix of a[0..e] that occurs in the second. Invariant: every shorter suffix also occurs, because a suffix of an occurring string occurs. So the shortest absent substring ending at e has length c(e)+1 and starts at e−c(e), provided c(e) < e+1. Take the smallest length, and the earliest e on ties, which is also the earliest start for equal lengths. The automaton move is amortized O(1) because the length rises by at most one per character and falls only along suffix links.",
          "Cost: O(n+m) time, which matches the lower bound of reading both inputs once. The limiting resource is memory. For m = 10 million the automaton has up to 20 million states and 30 million transitions. A dense 26-way table would take about 2 GB, so use sparse edges at about 5 bytes each plus 12 bytes per state, roughly 0.4 GB. A suffix array plus an LCP array for the second identifier, 4 bytes per entry each, is about 80 MB, and with the 10 MB text about 90 MB, which gives matching statistics in roughly O(n log m) in far less memory.",
          "The first identifier is never stored: stream it and keep only the best length and end position, then re-read that range to print the answer. Edge cases: identical identifiers or an empty first identifier return an empty string, and an empty second identifier returns the first character.",
        ],
      },
    },
    "lowest-shared-owner": {
      opening: {
        Junior: "Given an ownership tree of at most 20 teams, each team listing its sub-teams, and two team names, return the closest team that owns both. A team owns itself. If a name is missing, say so clearly. If Ops owns Infra, and Infra owns Build and Deploy, then Build and Deploy share Infra. Walk this example by hand, then write the simple version.",
        "Mid-level": "Given an ownership tree of teams and two team names, return the closest team that owns both, where a team counts as owning itself. Report clearly when either name is absent.",
        Senior: "An ownership tree has ten million teams and may be a single chain that deep. Answer one hundred million queries, each naming two teams, with the closest team that owns both, where a team owns itself, and a clear result for a missing name. Avoid recursion, stay near 1 GB, and say what you precompute and what a query costs.",
      },
      answer: {
        Junior: [
          "Approach: find the path from the root to each team by walking down the tree and recording the teams on the way. For Build the path is Ops, Infra, Build. For Deploy it is Ops, Infra, Deploy. Compare the two paths from the front and keep the last team where they still match. Here that is Infra. For Ops and Build the paths are Ops and Ops, Infra, Build, and the match stops after Ops, so the answer is Ops. A team that sits on the other's path is itself the answer.",
          "Cost: each path takes O(n) time for n teams and O(h) space for tree height h, so the whole answer is O(n). Boundary cases: if either name is not in the tree, return a clear not-found result and say which name is missing, instead of returning the root. Asking for the same team twice returns that team, and an empty tree has no answer. Ask whether names can repeat, because the path method assumes each name appears once.",
        ],
        "Mid-level": [
          "Approach: a post-order traversal where each call returns the lowest owner found in its subtree, or nothing. A team whose name matches either query returns itself. If two different children both return something, the current team is the answer. Otherwise it passes up the single result it has. A team counts as owning itself because a matching ancestor returns itself before any lower pair can appear. Example: with Infra under Ops and Build and Deploy under Infra, Build and Deploy meet at Infra.",
          "A tempting shortcut is to stop there. If Deploy does not exist, a search for Build and Deploy returns Build, which looks like a real answer. Keep two flags, set when each name is matched anywhere, and visit the whole tree instead of returning early at the first match. After the traversal, return a clear not-found result if either flag is false. Decide with the interviewer what a repeated name means, and reject duplicates rather than guess.",
          "Cost: every team is visited once, so O(n) time, with O(h) auxiliary stack for height h, which is O(n) for a chain. State the order, post-order, out loud. Tests: an ancestor query such as Ops and Build, the same team twice, siblings, one name missing, both missing, a single-team tree, and a deep chain. If depth can be large, use an iterative traversal with explicit parent links.",
        ],
        Senior: [
          "Approach: precompute once, then answer each query cheaply. Walk the tree iteratively, recording an Euler tour of team indexes, each team's depth, its first position in the tour, and a hash map from name to index. Looking up both names in the map handles the missing-name case before any tree work. Invariant: the closest shared owner of two teams is the shallowest team in the tour between their first positions, and an ancestor is covered because it appears in that range. A range-minimum query over depths answers each question.",
          "Memory: the tour has about 20 million entries, so a classic sparse table with 25 levels needs about 2 GB at 4 bytes per entry, which is over budget. Instead split the tour into blocks of 32 entries, build a sparse table over the roughly 625,000 block minimums, about 50 MB, and scan up to 32 entries at each end of a query. The tour and depth arrays take about 160 MB, so the index is near 210 MB before the name map. The explicit traversal stack holds at most ten million 32-bit indexes, 40 MB, even for a chain.",
          "Cost: preprocessing is O(n), about 10^7 steps, and each of the 10^8 queries is a hash lookup plus a constant of about 64 array reads, so cache misses matter more than arithmetic. If the tree changes, build a new snapshot and swap a pointer so readers never see a half-built index. Edge cases: unknown names return not-found from the map before any range query, equal names return that team, and a name that appears twice is rejected at build time instead of answered ambiguously.",
        ],
      },
    },
    "concurrent-builds": {
      opening: {
        Junior: "A log of at most 30 characters contains Q, R and D. Each build emits Q, then R, then D, and builds may interleave without IDs. Return the smallest number of builds in progress at once, or -1 if the log is impossible. For QQRDRD the answer is 2.",
        "Mid-level": "Each build emits Q, R, and D in order. An interleaved log lacks build IDs. Return the smallest number of simultaneous build slots needed, or reject an impossible log.",
        Senior: "A log of up to ten million characters from many builds contains Q, R and D, with no build IDs. Each build emits them in that order. Return the smallest number of simultaneous build slots, or reject the log, and prove that your counters are necessary and sufficient. Say how the work can be split across machines.",
      },
      answer: {
        Junior: [
          "Approach: keep three counters as you read the log: builds that have emitted Q only, builds that have emitted R but not D, and builds in progress. On Q, add one to the Q-only count and to the in-progress count. On R, a Q-only build must exist, so move one from Q-only to running. On D, a running build must exist, so remove one from running and from in progress. Track the largest in-progress value. Example: QQRDRD gives in progress 1, 2, 2, 1, 1, 0, so the answer is 2.",
          "Cost: one pass, O(n) time and O(1) space. Boundary cases: an empty log needs 0 slots. A log starting with D, such as DQR, fails at the first character. A log that ends with builds still in progress, such as QRQD, is rejected because a build never finished. QRDQRD returns 1 because the builds never overlap.",
        ],
        "Mid-level": [
          "Approach: process characters left to right with counters q, r and d for the totals so far. The log is valid exactly when d ≤ r ≤ q in every prefix and q = r = d at the end. The slot count is the maximum over prefixes of q − d. Builds are interchangeable, so a free R can serve any build waiting for it. Example: QQRDRD has q−d equal to 1, 2, 2, 1, 1, 0, so the answer is 2.",
          "A tempting shortcut is to check only that the three totals are equal. QDR has one of each letter but the D comes before its R, so it is impossible. The prefix check catches it, since d=1 exceeds r=0. Cost: O(n) time and O(1) auxiliary space. Reject any other character, and an empty log returns 0.",
        ],
        Senior: [
          "Invariant: every prefix satisfies d ≤ r ≤ q, and the final counts are equal. Necessary: a D needs an earlier R from the same build, and an R needs an earlier Q. Sufficient: match the i-th Q to the i-th R and to the i-th D. The i-th R comes after the i-th Q because r ≤ q holds at that point, and likewise for D. Slots: at any moment q − d builds have started and not finished, so that many slots are needed, and reusing a slot as soon as a build ends achieves exactly the maximum of q − d.",
          "At ten million characters the limiting resource is input bandwidth, about 10 MB read once, not memory: three 32-bit counters suffice. Any correct algorithm must read every character, since swapping one adjacent pair can change validity, so O(n) is a lower bound. To split the work across machines, each chunk reports its net change in q, r and d and the minimum of r−d, q−r and the maximum of q−d over its own prefixes. A reducer combines them in order by adding the running totals before each chunk.",
        ],
      },
    },
    "maintenance-union": {
      opening: {
        Junior: "Given up to ten maintenance windows [start, end) with integer minutes, report total downtime in minutes, counting overlapping minutes once. For [1,4), [3,6) and [8,9) the total is 6. Write the baseline.",
        "Mid-level": "Combine overlapping half-open maintenance windows and report total downtime. Input order is arbitrary.",
        Senior: "Ten million half-open maintenance windows arrive from many machines in arbitrary order, with integer second timestamps inside one year, which is about 31.5 million distinct values. Report total downtime in seconds. State your sweep invariant and how the plan changes if timestamps are arbitrary 64-bit integers.",
      },
      answer: {
        Junior: [
          "Approach: mark each minute that falls inside any window in a set, then report the size of the set. For [1,4), [3,6) and [8,9) the minutes are 1, 2, 3, 4, 5 and 8, so the total is 6, and minute 3 is counted once. For each window add every minute from start up to but not including end.",
          "Cost: O(total window length) time and the same space, which is fine for ten small windows. Boundary cases: an empty window with start equal to end adds nothing, and an empty input returns 0. Two windows that touch, such as [1,3) and [3,5), add 2 plus 2, which is 4 either way.",
        ],
        "Mid-level": [
          "Approach: sort windows by start. Keep the current merged window [s, e). For the next window, if its start is at most e, extend e to the larger of e and its end. Otherwise add e − s to the total and begin a new merged window. At the end add the last e − s. For [1,10), [2,4), [5,6) the merged window stays [1,10), so the total is 9.",
          "A tempting shortcut is to set e to the next window’s end instead of the larger value. Then [2,4) shrinks the window to [1,4), the window [5,6) looks separate, and the total becomes 3 + 1 = 4, not 9. Cost: O(n log n) time for the sort and O(n) auxiliary space if you sort a copy, or O(log n) with an in-place sort. Skip windows with end ≤ start, and reject or flag a window with end < start.",
        ],
        Senior: [
          "Invariant: after processing windows in start order, the current component [s, e) is the union of everything seen that overlaps or touches it, with e the largest end so far, and all closed components end before s. This holds because starts never decrease. Once a window starts after e, the component [s, e) cannot overlap it or any later window, since their starts are at least as large, so its length can be added permanently.",
          "The limiting resource at ten million windows is memory and the sort. Sorting 10 million pairs at 16 bytes is 160 MB and about 2.3 × 10^8 comparisons. Because timestamps fit in 2^25, a difference array of 31,536,001 32-bit cells, 126 MB, avoids sorting: add one at each start, subtract one at each end, then prefix-sum and count seconds with a positive total. That is O(n + T) time. With 64-bit timestamps the range is too large, so sort. Union length has a known Ω(n log n) comparison lower bound for real coordinates. To scale out, merge each machine’s windows locally and combine the sorted streams with a k-way merge.",
        ],
      },
    },
    "the-quietest-shard": {
      opening: {
        Junior: "Given at most 10 positive request counts and a number k, split the sequence into at most k contiguous shards to minimize the largest shard total. For counts 7, 2, 5, 10, 8 and k = 2 the answer is 18. Write the baseline.",
        "Mid-level": "Partition a sequence of positive request counts into at most k contiguous shards to minimize the largest shard total.",
        Senior: "Partition ten million positive request counts, each up to one billion, into at most 1,000 contiguous shards to minimize the largest shard total. State how many feasibility checks you need, why the search range is that small, and why 64-bit sums matter.",
      },
      answer: {
        Junior: [
          "Approach: try each possible cap from the largest single count up to the total. For a cap, walk left to right, add counts to the current shard, and start a new shard when the next count would exceed the cap. The first cap that needs at most k shards is the answer. Example 7, 2, 5, 10, 8 with k = 2: cap 17 gives shards 7+2+5, 10, 8 which is three. Cap 18 gives 14 and 18, which is two, so the answer is 18.",
          "Cost: at most total−max+1 caps, each checked in O(n), which is fine for small input. Boundary cases: k = 1 returns the total, 32 here, and k at least the length returns the largest single count. A cap below the largest count is never feasible.",
        ],
        "Mid-level": [
          "Approach: the answer lies between the largest count and the total, and feasibility is monotone: if cap C works, C+1 works with the same partition. Binary search that range. To check a cap, greedily fill shards left to right and start a new shard only when the next count does not fit, then compare the shard count with k. Example 7, 2, 5, 10, 8 with k = 2 gives 18.",
          "A tempting shortcut is to cut when a shard reaches total divided by k. For 1, 1, 1, 1, 8 and k = 2 the target is 6, and a cut near it puts 8 with other counts, giving 12, while the best split is 4 and 8, giving 8. Cost: O(n log(total)) time and O(1) auxiliary space. Edge cases: k = 1, k larger than n, and a single huge count.",
        ],
        Senior: [
          "Invariant: feasible(C) is monotone, and greedy is optimal for a fixed C, because ending a shard later never increases the number of shards needed. Narrow the range: let S be the total and M the largest count. The answer is at least max(M, ceil(S/k)). With C ≥ S/k + M greedy always succeeds, since each of its first k shards closed because the next count did not fit, so each exceeds C − M ≥ S/k, which would make the first k shards sum to more than S. The range has width at most M = 10^9, so about 30 feasibility checks suffice.",
          "At ten million counts the data is 40 MB as 32-bit values, so each check is one 10^7-step pass of roughly 20 ms and the whole search takes well under a second. Sums can reach 10^16, above 2^53 and 2^31, so use 64-bit integers or BigInt, never doubles. Greedy checking is sequential, so parallelize across independent candidate caps instead. Reading the input is an Ω(n) lower bound. Edge cases are k = 1 and k larger than the count length.",
        ],
      },
    },
    "cyclic-prerequisites": {
      opening: {
        Junior: "Given up to eight tasks numbered 0 to n−1 and prerequisite pairs [a, b] meaning a runs before b, return an order that respects every pair, or report that none exists. For n = 4 and pairs [0,1], [1,2], [0,3], one valid order is 0, 1, 3, 2.",
        "Mid-level": "Given tasks and directed prerequisites, return a valid execution order or a concrete dependency cycle.",
        Senior: "Given ten million tasks and fifty million directed prerequisites, return a valid order or one concrete cycle as a certificate. State the invariant that proves your cycle is real, budget memory for the graph, and explain why you cannot recurse.",
      },
      answer: {
        Junior: [
          "Approach: count each task’s unmet prerequisites, then repeatedly run a task with zero unmet prerequisites and decrement the count of its successors. For [0,1], [1,2], [0,3] the counts are 0, 1, 1, 1. Run 0, which frees 1 and 3. Run 1, which frees 2. Run 3, then 2. The order is 0, 1, 3, 2. If fewer than n tasks run, a cycle blocks the rest, so report that no order exists.",
          "Cost: O(n + number of pairs) time and O(n + pairs) space for the successor lists. Boundary cases: an isolated task with no pairs runs at any time, and a pair [2,2] is a cycle on its own, since task 2 would wait for itself. The pairs [0,1] and [1,0] leave zero tasks runnable.",
        ],
        "Mid-level": [
          "Approach: depth-first search with three colors: unvisited, on the current path, and finished. Keep the path as an explicit stack. If an edge reaches a node on the current path, the cycle is the path from that node to the current one. Finished nodes, pushed in reverse finishing order, form the valid order when no cycle exists. Verify the answer by checking that each consecutive pair, including last to first, is an edge.",
          "A tempting shortcut is to run the counting method and call all leftover tasks the cycle. With edges 0→1, 1→0 and 1→2 the leftover set is 0, 1 and 2, but task 2 is not on the cycle. Cost: O(V + E) time and O(V) auxiliary space for colors and the stack. Use an explicit stack because a long chain overflows recursion. Include isolated nodes and disconnected cycles.",
        ],
        Senior: [
          "Invariant: during depth-first search the nodes marked on-path form a single directed path from the root of the current tree. An edge to an on-path node therefore closes a real cycle made of that path segment plus the edge. A cycle also always exists when the order fails, because a graph with no cycle has a topological order. Recursion is impossible since the path can be ten million deep, so keep an explicit stack and a per-node edge cursor.",
          "The limiting resource is memory. A compressed adjacency layout needs 50 million 4-byte targets, 200 MB, plus 40 MB of offsets. Color, parent and cursor arrays add about 90 MB, for roughly 330 MB in total. A faster alternative is counting-based removal first, which is cache friendly. If tasks remain, each has an unprocessed predecessor, so build reverse edges for only the leftover tasks and walk predecessors until a node repeats. That repeat yields a cycle in O(V + E). Every edge could create the only cycle, so Ω(V + E) time is unavoidable.",
        ],
      },
    },
    "bounded-event-deduplication": {
      opening: {
        Junior: "Events arrive as (time in seconds, id) in nondecreasing time order. Emit an event unless the same id was seen 60 seconds ago or less, and count suppressed arrivals as sightings. For (0,a), (30,a), (70,a), (100,b) and (131,a) emit (0,a), (100,b) and (131,a). Write the baseline with a map from id to last time seen.",
        "Mid-level": "For timestamp-ordered events, suppress an ID seen in the preceding sixty seconds. Suppressed arrivals also count as sightings.",
        Senior: "A stream of ten million events arrives in timestamp order, with at most one million distinct IDs in any sixty-second window. Suppress an event when its ID was seen at most 60 seconds earlier, counting suppressed arrivals as sightings. State the invariant, bound the memory, and say what happens when the stream has no bound on total distinct IDs.",
      },
      answer: {
        Junior: [
          "Approach: keep a map from id to the time of its latest sighting. For each event, look up the id. If a time exists and now minus that time is at most 60, suppress the event. Otherwise emit it. In both cases store the current time. Example: (0,a) emits. (30,a) is 30 later, suppressed, and refreshes a to 30. (70,a) is 40 after 30, so it is suppressed too. (100,b) is new. (131,a) is 61 after 70, so it emits.",
          "Cost: O(1) expected per event. This baseline never forgets an id, so memory grows with distinct ids. Boundary cases: a gap of exactly 60 is suppressed and a gap of 61 emits. Two events at the same second are a gap of 0 and are suppressed.",
        ],
        "Mid-level": [
          "Approach: keep the map from id to latest sighting time, plus a queue of (time, id) pairs, one per arrival including suppressed ones. Before handling an event at time t, pop queue entries whose time is more than 60 before t. Delete the id from the map only if the map still stores that popped time. Then apply the same suppress-or-emit rule and push the new pair.",
          "A tempting shortcut is to delete an id whenever its oldest entry expires. If a is seen at 0 and 50, the entry from 0 expires once an event at 61 or later arrives, and deleting a would let an event at 70 emit even though a was seen 20 seconds earlier. The time check prevents that. Cost: O(1) amortized per event, and O(number of arrivals in the last 60 seconds) space. Events that tie in time are processed in arrival order.",
        ],
        Senior: [
          "Invariant: after handling the event at time t, the table holds, for each id seen in the last 60 seconds, its exact latest sighting time, and a lookup always compares that stored time, so an entry that is merely stale is never trusted. To bound memory without a per-arrival queue, keep two tables by 60-second epoch. Look up in the current table, then the previous one. Write only to the current one. At each epoch boundary discard the previous table, which holds only entries older than 60 seconds.",
          "The limiting resource at ten million events is the live window, not the stream length. With at most one million distinct ids per window, two epochs hold at most about two million entries. Open addressing with 16-byte slots at 50 percent load is roughly 2^22 slots, 64 MB. Time per event is O(1). Exactness requires remembering every distinct id in the window, so a space lower bound of Ω(distinct ids in window) applies. A Bloom filter would trade that for false suppressions, which this contract does not allow.",
        ],
      },
    },
    "merge-audit-streams": {
      opening: {
        Junior: "Merge two timestamp-sorted lists of audit events into one sorted list. When timestamps tie, the event from the first list comes first. For 1a, 3b and 1c, 2d the result is 1a, 1c, 2d, 3b. Write the baseline with two pointers.",
        "Mid-level": "Merge k timestamp-sorted iterators lazily. Break timestamp ties by stream index and preserve order within streams.",
        Senior: "Merge 4,096 timestamp-sorted log streams totalling ten million events lazily, breaking timestamp ties by stream index and preserving order within each stream. Each stream is read from disk and the merger has a memory budget of 100 MB. Explain your invariant, your read buffering and the comparison lower bound.",
      },
      answer: {
        Junior: [
          "Approach: keep one pointer into each list. Compare the two current events and take the first list’s event when its timestamp is less than or equal to the second’s, otherwise take the second’s, then advance the pointer you took from. When one list runs out, append the rest of the other. Example: 1a, 3b with 1c, 2d. Compare 1a and 1c: a tie, so take 1a. Compare 3b and 1c: take 1c. Compare 3b and 2d: take 2d. Then 3b remains, giving 1a, 1c, 2d, 3b.",
          "Cost: O(n+m) time, one comparison per output event, and O(n+m) space for the output list. Boundary cases: an empty first list returns the second list, two empty lists return an empty list, and the less-than-or-equal rule guarantees that equal timestamps take the first list’s event first.",
        ],
        "Mid-level": [
          "Approach: keep a min-heap holding the current head of every non-empty stream, ordered by timestamp and then by stream index. Pop the smallest, yield it, advance that stream, and push its next event if one exists. The heap never holds two events from one stream, so order within a stream is preserved, and the stream index breaks timestamp ties as required. Pulling from an iterator only when its head is popped keeps the merge lazy.",
          "A tempting shortcut is to concatenate everything and sort by timestamp. That loads every event, and a sort that is not stable can reorder equal timestamps, so stream 0’s second event at time 5 could come before its first. A heap keyed only by timestamp also breaks ties arbitrarily. Cost: O(N log k) time for N total events, since each event is pushed and popped once at O(log k), and O(k) auxiliary space. Empty iterators are simply never pushed.",
        ],
        Senior: [
          "Invariant: the heap holds exactly one unconsumed head for each non-exhausted stream. Because each stream is sorted, the heap minimum under the pair of timestamp and stream index is no larger than any unconsumed event, so each popped event is next in the merged order, and equal timestamps leave in stream-index order. A tournament tree instead of a heap needs about log2 k comparisons per output rather than about 2 log2 k for a pop plus a push. For k = 4,096 that is 12 comparisons.",
          "The limiting resource at ten million events is I/O buffering, not CPU: 10^7 × 12 comparisons is about 1.2 × 10^8, well under a second. A 16 KiB read buffer per stream costs 64 MiB for 4,096 streams, inside the 100 MB budget, while larger buffers would break it. In the comparison model any merge needs Ω(N log k) comparisons, since the number of ways to interleave k equal-sized sorted streams is about k^N, so the heap approach is optimal up to constants. Put the stream index in the key and never rely on arrival order.",
        ],
      },
    },
    "minimum-repair-window": {
      opening: {
        Junior: "Given a list of log entry codes and a list of required codes with no repeats, return the shortest contiguous run of entries that contains every required code at least once, leftmost on ties, or an empty run if none exists. For entries E4 E1 E4 E2 E1 E4 and required E1, E2, E4, the answer is E1 E4 E2.",
        "Mid-level": "Find the shortest contiguous sequence of log entries containing all required error codes with their required multiplicities.",
        Senior: "Find the shortest contiguous run in a stream of ten million log entries that contains each of 500 required error codes with its required multiplicity. Entries arrive once and the run could span the whole stream. Prove why two pointers are enough, and budget the memory for the window.",
      },
      answer: {
        Junior: [
          "Approach: try every start index. From each start, extend the end one entry at a time while noting which required codes have appeared, and stop at the first end where all are present. Keep the shortest run, replacing it only when strictly shorter, so the leftmost wins ties. Example: starting at index 0, E4 E1 E4 E2 covers all three codes in length 4. Starting at index 1, E1 E4 E2 has length 3, the best. Starting at index 2, E4 E2 E1 is also length 3 but later, so it does not replace.",
          "Cost: O(n²) windows with a set lookup per step, which is fine for small input. Boundary cases: if a required code never appears, return an empty run, and if the entry list is shorter than the required list the answer is empty too. A required list with no codes is out of scope here.",
        ],
        "Mid-level": [
          "Approach: a sliding window with counts. Store need[code] for each required code and a counter of how many required codes currently have their count met. Extend the right end, adding to the window counts and raising the met counter when a code reaches its needed count. While every code is met, record the window if it is shorter than the best, then remove the left entry, lowering the met counter if a count drops below need. Each index enters and leaves once.",
          "A tempting shortcut is to track only which distinct codes are present. With entries E1 E2 E1 and a need of two E1 and one E2, the window E1 E2 looks complete but holds one E1, and the real answer is all three entries. Cost: O(n) time and O(r) space for r distinct required codes. Ignore codes that are not required, return an empty result when nothing satisfies the need, and decide that an empty requirement returns an empty window.",
        ],
        Senior: [
          "Invariant: for each right end r, let L(r) be the largest left index such that entries L through r satisfy every requirement. If L(r) through r is valid, then L(r) through r+1 is valid too, so L(r+1) ≥ L(r): the left pointer never moves backward. Two pointers therefore examine every minimal window in O(n) time, with each entry added and removed once. The counts need an array of 500 counters and a met counter, a few kilobytes.",
          "The limiting resource at ten million entries is the window buffer, not the counters. To advance the left pointer the algorithm must revisit entries inside the window, and in the worst case the window is the whole stream, ten million 32-bit codes, which is 40 MB. If the source can be re-read, a second reader for the left pointer needs O(1) extra memory. Any entry may hold the only copy of a needed code, so every correct algorithm must read all of them, an Ω(n) lower bound. Report no match when a requirement exceeds the total count of its code.",
        ],
      },
    },
    "replica-reachability": {
      opening: {
        Junior: "A grid of at most 10 by 10 cells marks healthy zones with . and unavailable zones with #. Return the shortest four-direction path between two healthy cells as a list of coordinates, or an empty list if unreachable. In a three-by-three grid where the middle row reads # # ., the shortest path from row 0, column 0 to row 2, column 0 has six moves.",
        "Mid-level": "A grid marks healthy and unavailable zones. Return the shortest four-direction path between two healthy coordinates.",
        Senior: "A grid has ten million cells, 10,000 rows by 1,000 columns, with unavailable zones marked. Return the shortest four-direction path between two healthy coordinates within 64 MB of extra memory. Explain the invariant, how you store the path, and how you avoid exploring half the grid for a nearby target.",
      },
      answer: {
        Junior: [
          "Approach: breadth-first search from the start. Put the start in a queue, and for each cell taken out, look at its four neighbors that are inside the grid, healthy and not yet seen. Mark each as seen when you add it, and remember which cell it came from. When the target is reached, follow the remembered cells back to the start and reverse them. In the example the path goes right twice, down twice, then left twice: six moves and seven cells.",
          "Cost: each cell enters the queue at most once, so O(R·C) time and space for R rows and C columns. Boundary cases: if the start equals the target, return just that cell. If either end is unavailable, or the queue empties first, return an empty list. Test a one-cell grid.",
        ],
        "Mid-level": [
          "Approach: breadth-first search with visited marks set when a cell is enqueued, so a cell is never queued twice, and a predecessor array to rebuild the path. Cells leave the queue in nondecreasing distance, so the first time the target is discovered its distance is minimal. Rebuild by walking predecessors from the target and reversing.",
          "A tempting shortcut is a greedy walk that always steps toward the target. Take a three-by-three grid whose middle row reads # # . with the target in the bottom-left corner: stepping down from the top-left corner hits an unavailable cell, and the greedy rule has no way to recover. Depth-first search finds a path but not necessarily the shortest. Cost: O(R·C) time and O(R·C) space. Handle identical endpoints, an unavailable endpoint, and disconnected regions by returning an empty list.",
        ],
        Senior: [
          "Invariant: when a cell is dequeued, its recorded distance d is the true shortest distance, and the queue holds only cells at distances d and d+1. A cell first enqueued at distance d+1 cannot have a shorter route, because every cell at distance at most d was already expanded. Storage: ten million cells need a visited bitmap of 1.25 MB, and recording the direction each cell was reached from takes 2 bits per cell, 2.5 MB. The path is rebuilt by stepping back along those directions, with no 40 MB predecessor array.",
          "The limiting resource is the queue frontier and memory traffic. In the worst case the frontier holds many cells, up to 40 MB as 32-bit indexes, still within the 64 MB budget. A nearby target should not cost half the grid. Bidirectional search from both ends explores two discs of radius d/2 instead of one disc of radius d, about half the cells, and A* with Manhattan distance is admissible for four-direction moves. When the target is unreachable every reachable cell must be examined, so Ω(R·C) in the worst case is unavoidable.",
        ],
      },
    },
    "fair-retry-order": {
      opening: {
        Junior: "Jobs are single letters. Two runs of the same job need at least k other slots between them, and an idle slot is allowed. Return the minimum number of slots needed to run every job. For A, A, A, B with k = 2 the answer is 7: A B _ A _ _ A.",
        "Mid-level": "Given job IDs and a cooldown of k slots between identical IDs, construct a minimum-length schedule allowing idle slots.",
        Senior: "Schedule ten million jobs with up to one million distinct IDs and a cooldown of up to one million slots. Return the minimum schedule length, describe how to emit the schedule without materializing long runs of idle slots, and prove that your length is a lower bound.",
      },
      answer: {
        Junior: [
          "Approach: simulate slot by slot. Keep each job’s remaining count and the next slot where it may run. At each slot, among jobs that still have runs left and are allowed to run, pick the one with the most runs left and run it. If none is allowed, the slot is idle. Example: A, A, A, B with k = 2. Slot 0 runs A, which is ready again at slot 3. Slot 1 runs B, slot 2 is idle, slot 3 runs A, slots 4 and 5 are idle, and slot 6 runs A. That is seven slots.",
          "Cost: the schedule is at most about N(k+1) slots long, and each slot scans the distinct jobs, which is fine for small input. Boundary cases: k = 0 means no idle slots, so the answer is N. A single job runs in 1 slot, and an empty job list takes 0 slots.",
        ],
        "Mid-level": [
          "Approach: let f be the largest count and c the number of jobs with that count. The most frequent job needs f runs with at least k slots between them, so a schedule needs at least (f−1)(k+1)+c slots, because all c top jobs finish in the last block. It also needs at least N slots. The minimum is the larger of the two. To build it, repeat: take the available job with the most runs left and place it, or place an idle slot if none is available, using a max-heap by remaining count and a queue of cooling jobs.",
          "A tempting shortcut is to count idle slots as (f−1)·k. For A A A B B B with k = 2 that predicts 4 idle slots and length 10, but B fills the gaps: A B _ A B _ A B has length 8, which matches (3−1)(3)+2. Cost: counting is O(N) time and O(D) space for D distinct jobs, and building with a heap is O(N log D) plus the idle slots. Use 64-bit lengths when k is large.",
        ],
        Senior: [
          "Invariant: the length is max(N, (f−1)(k+1)+c). Lower bound: each of the c jobs with count f needs f runs with k slots between them, so its last run is at slot (f−1)(k+1) or later. Those c last runs are distinct slots, so the schedule has at least (f−1)(k+1)+c slots. Every job also needs a slot, so N is a lower bound. A greedy schedule that always runs the available job with the most remaining runs, or idles, meets the bound.",
          "At ten million jobs the limiting resource is the output, not the input. With k up to 10^6 and f up to 10^7 the length can reach about 10^13, far beyond memory and past 32-bit integers, though still below 2^53, so 64-bit arithmetic is exact. Count in a one-million-entry table of 4 bytes, 4 MB, in O(N) time, then emit the schedule lazily as runs of jobs and counted idle gaps. A heap-based generator costs O(log D), about 20 steps per job, roughly 2 × 10^8 for ten million jobs. Reading the input once is an Ω(N) lower bound.",
        ],
      },
    },
    "streaming-latency-median": {
      opening: {
        Junior: "Latencies arrive one by one as integers. After every insert, return the median, using the average of the two middle values when the count is even. After 5, 2, 8 and 3 the medians are 5, 3.5, 5 and 4. Write the baseline that keeps a sorted array.",
        "Mid-level": "Maintain the median of a stream of integer latencies after every insert. For even counts return the average of the two middle observations.",
        Senior: "Ten million integer latencies in milliseconds, each between 0 and 60,000, arrive one at a time. Return the exact median after every insert using at most 1 MB of memory. Explain why heaps do not fit, what you use instead, and what changes with unbounded values.",
      },
      answer: {
        Junior: [
          "Approach: keep a sorted array. For each new latency, find its position with binary search, insert it there by shifting the later elements, and read the middle. With an odd count the median is the middle element, and with an even count it is the average of the two middle ones. Example: 5 gives [5], median 5. Insert 2 to get [2,5], median 3.5. Insert 8 to get [2,5,8], median 5. Insert 3 to get [2,3,5,8], median (3+5)/2 = 4.",
          "Cost: finding the position is O(log n) but shifting is O(n), so n inserts cost O(n²) in the worst case, which is fine for small input. Reading the median is O(1). Boundary cases: duplicates are inserted normally, a single value is its own median, and an empty stream has no median, so return nothing.",
        ],
        "Mid-level": [
          "Approach: split the values into a lower half in a max-heap and an upper half in a min-heap. Invariants: every value in the lower heap is at most every value in the upper heap, and the lower heap has the same size as the upper heap or one more. Insert x into the lower heap if it is at most the lower top, otherwise into the upper heap, then move one top across if the sizes break the rule. The median is the lower top for an odd count and the average of both tops for an even count.",
          "A tempting shortcut is a running average. For 1, 1, 100 the mean is 34 but the median is 1. Duplicates are safe because ties use at-most comparisons. Cost: O(log n) per insert and O(1) per median query, with O(n) space for all stored values. The average of two integers can end in .5, so return a float or the sum and a flag.",
        ],
        Senior: [
          "Invariant: keep a count per millisecond value, 60,001 counters, with a Fenwick tree over them so that prefix counts take O(log U) with U = 60,001, about 16 steps. After n inserts the median ranks are ceil(n/2) and floor(n/2)+1, and for an odd n they coincide. Find the value at a rank by descending the Fenwick tree in powers of two: at each step, jump ahead when the prefix count is still below the rank.",
          "Memory: 60,001 counters of 4 bytes is 240 KB, inside the 1 MB budget, whereas two heaps of ten million 4-byte values need at least 40 MB. Time: each insert costs about 16 steps to update and 2 × 16 to find both ranks, so ten million inserts take around 5 × 10^8 simple steps. With unbounded values a one-pass exact median must keep essentially every value, so linear memory is unavoidable, and the bounded range is what allows constant memory. If the range grew, switch to a quantile sketch and state its error.",
        ],
      },
    },
    "tree-round-trip": {
      opening: {
        Junior: "Implement encode(root) and decode(data) for a binary tree of at most 15 nodes holding non-negative integers. Preserve missing children, so a root of 4 with only a right child of 4 round-trips with its left child empty. Write the baseline encoding for that example and the decoding loop.",
        "Mid-level": "Implement encode(root) and decode(data) for an ordered binary tree of signed integers. Preserve missing children and duplicate values. For example, a root of 4 with a right child of 4 must survive the round trip with its left child empty. Define what happens on malformed input.",
        Senior: "Implement encode(root) and decode(data) for an ordered binary tree of up to ten million signed 32-bit integers that may form a single chain of that depth. Preserve missing children and duplicates, such as a root of 4 with only a right child of 4. Define malformed-input behavior, avoid recursion, and budget memory beyond the tree itself at 64 MB.",
      },
      answer: {
        Junior: [
          "Approach: write the tree in preorder, one token per node, using # for each missing child. A root of 4 with only a right child of 4 becomes 4,#,4,#,#. To decode, keep a cursor over the tokens. If the token is #, return an empty child. Otherwise make a node with that number, then decode its left child and then its right child. Reading 4, #, 4, #, # builds a root 4 with an empty left child and a right child 4 that has no children.",
          "Cost: a tree of n nodes writes 2n+1 tokens, so both steps are O(n), and the recursion depth equals the tree height. Boundary cases: an empty tree writes just #, and a single node 7 writes 7,#,#. If the tokens run out early, or tokens remain after the tree is complete, report an error instead of guessing.",
        ],
        "Mid-level": [
          "Approach: preorder with an explicit # token for each missing child, joined by commas, so signed values such as -3 and duplicates are ordinary tokens. A root 4 with only a right child 4 is 4,#,4,#,#. Decode with one shared cursor: # returns no node, and an integer builds a node and then recursively consumes its left and right subtrees. Reject malformed input: a token that is neither # nor a valid integer, running out of tokens, or tokens left over after the root completes.",
          "A tempting shortcut is a plain preorder without markers. A root 4 with only a right child 4 and a root 4 with only a left child 4 both encode as 4,4, so the shape is lost. Cost: 2n+1 tokens, O(n) time, and O(h) auxiliary stack for height h, plus the output. Use an explicit stack if the depth could be large.",
        ],
        Senior: [
          "Invariant: count open child slots. It starts at 1, a node consumes a slot and opens two, and a missing child consumes one. The tree is complete exactly when the count reaches zero, so trailing data or truncation is detected without reading ahead. Encode and decode iteratively with an explicit stack of 32-bit node indexes, because a left-leaning chain ten million deep overflows the call stack. The stack holds at most 10 million entries, 40 MB, inside the 64 MB budget.",
          "Format: a bitmap of 2n+1 bits for the shape, about 2.5 MB, followed by the values as zigzag varints of at most 5 bytes each, so signed values stay compact and the values take at most 50 MB. Stream the output instead of building one string. The limiting resource at ten million nodes is the stack and the values, not time, since both directions are O(n). The shape alone needs about 2n bits, because binary tree shapes with n nodes number about 4^n, so no encoding can be much smaller. Reject truncated data, extra bytes, and varints longer than five bytes.",
        ],
      },
    },
    "topic-hops": {
      opening: {
        Junior: "Implement shortestTrail(graph, start, target) for a directed graph of at most 12 topics. Return the path including both endpoints, or an empty list if unreachable. Given A → B, A → C, B → D and C → E → D, return A, B, D. Walk the example by hand before coding.",
        "Mid-level": "Implement shortestTrail(graph, start, target) for a directed unweighted graph. Return the path including both endpoints, or an empty list if unreachable. Given A → B, A → C, B → D and C → E → D, return A, B, D.",
        Senior: "A directed graph has ten million topics and fifty million links. Implement shortestTrail for a stream of queries, returning the path with both endpoints or an empty list. Typical trails are under ten hops, but some queries are unreachable. Bound the work an unreachable query can cost, and justify your memory use.",
      },
      answer: {
        Junior: [
          "Approach: breadth-first search from A, which explores topics in order of hop count. Queue A. Taking A out, discover B and C and remember that both came from A. Taking B out, discover D, from B. Now the target D is found. Walk back: D came from B and B came from A, so the trail is A, B, D, while A, C, E, D is longer. Mark a topic as seen when you discover it, so cycles cannot loop forever.",
          "Cost: each topic and link is looked at once, so O(V+E) time and O(V) space. Boundary cases: if start equals target return just that topic, an unknown or unreachable target returns an empty list, and a cycle back to the start does not loop because the start is already seen.",
        ],
        "Mid-level": [
          "Approach: breadth-first search. Mark each topic as seen when you enqueue it, record its predecessor, and stop when the target is discovered. Because topics leave the queue in nondecreasing hop count, the first discovery of the target is at its minimum distance. Rebuild the path by following predecessors from the target and reversing. Example: A→B, A→C, B→D, C→E, E→D gives A, B, D.",
          "A tempting shortcut is depth-first search, which returns the first path it finds. On this example, trying C first gives A, C, E, D with three hops, while A, B, D has two. Return [start] when start equals target and [] when the queue empties. Use a queue with a read index so dequeues are O(1). Cost: O(V+E) time and O(V) auxiliary space.",
        ],
        Senior: [
          "Invariant: bidirectional breadth-first search keeps two visited sets holding exact distances from the start and to the target. Always expand a whole layer of the side with the smaller frontier. When a layer touches a node already seen by the other side, scan the entire layer and take the smallest total distance, which is exact because every node within the explored radius on both sides is known. With an average out-degree of 5, a one-sided search to ten hops can touch about 5^10, nearly 10 million topics. Two searches of depth five touch about 2 × 5^5, which is 6,250.",
          "The limiting resource at ten million topics is memory and cache misses. A forward adjacency array of 50 million 4-byte targets is 200 MB plus 40 MB of offsets, and the backward search needs the same for reversed links, about 480 MB together, plus 80 MB of distance arrays. An unreachable query can still explore a whole reachable region, an Ω(V+E) worst case, so cap the visited nodes per query and precompute strongly connected components and topological levels to reject many pairs immediately. Use a per-query epoch stamp in the distance array to avoid clearing ten million entries.",
        ],
      },
    },
  },
  oral: {
    "oral-window-counts": {
      opening: {
        Junior: "A sliding window keeps a running total between two pointers. When can it replace checking every pair of start and end positions in a list of non-negative numbers?",
        "Mid-level": "When can a sliding window replace a nested scan?",
        Senior: "When can a sliding window replace a nested scan on a stream of ten million values, and what property of the problem must you prove before you trust it?",
      },
      answer: {
        Junior: [
          "Core idea: the window is a left and a right pointer with a running total. Extending the right pointer adds one number, and moving the left pointer removes one, so each number is added once and removed once instead of being rescanned. It works when the numbers are non-negative, because adding makes the total larger and removing makes it smaller. Example: find the shortest run with sum at least 7 in 2, 3, 1, 2, 4, 3. The window 2,3,1,2 reaches 8, and shrinking and extending ends at 4,3, which sums to 7 with length 2.",
          "Cost: each pointer only moves forward, so O(n) time, against O(n²) for checking all pairs, and O(1) extra space. It stops working when values can be negative, because adding a number can lower the total and the pointer rule no longer tells you which way to move.",
        ],
        "Mid-level": [
          "Core idea: the problem has a window condition that is monotone, so growing a valid window keeps it valid, or every window inside a valid window is valid. Then for each right end the best left end never moves backward, and two pointers examine O(n) windows instead of O(n²). Example: the longest substring with no repeated character, keeping counts of characters in the window and moving the left pointer past a repeat.",
          "Counterexample: the shortest run with sum at least 5 in 1, 1, -1, 5. Negative numbers break monotonicity, and the window method answers 3 where the right answer is 1. Cost: O(n) time because each pointer moves at most n times, and O(1) extra space for sums or O(alphabet) for character counts. Name the monotone property before choosing the method.",
        ],
        Senior: [
          "Prove monotonicity first. Let valid(l, r) say that a window satisfies the condition, and let L(r) be the largest left index that is valid for right end r. The method is correct when valid(l, r) implies valid(l, r+1) and valid(l−1, r), because then L(r+1) ≥ L(r) and a left pointer that only moves right visits every candidate. For non-negative sums this holds. For signed values it does not, and a streaming version would need prefix sums with a structure that looks up earlier prefixes.",
          "At ten million values the cost is about 2 × 10^7 pointer moves, tens of milliseconds, and sums need O(1) memory. A streaming version must buffer the window, because the left pointer needs the elements it removes, so the buffer can be as large as the window, up to 40 MB for 32-bit values. Reading every value is an Ω(n) lower bound. If values can be negative, use prefix sums with a monotonic deque for the shortest subarray with a minimum sum, which stays O(n).",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: find the shortest run with sum at least 5 in 1, 1, -1, 5. The window grows to the whole list, sum 6. Shrinking drops the first 1 and still has sum 5, length 3. Dropping the second 1 gives 4, below 5, so the shrink stops. The answer is 3, but the run 5 alone has length 1. The negative number let a useless prefix survive, because the sum fell below the target before the shrink could finish.",
        ],
        "Mid-level": [
          "Two plausible fixes are prefix sums with a monotonic deque, or prefix sums with a balanced ordered structure. The deque keeps candidate left prefixes in increasing order and removes any prefix larger than a newer one, since a newer, smaller prefix is a shorter and better start. That is O(n) in total, against O(n log n) for the ordered structure, so I choose the deque. On 1, 1, -1, 5 the prefixes are 0, 1, 2, 1, 6, and the deque pairs 6 with the prefix 1 just before the 5, giving length 1.",
        ],
        Senior: [
          "The assumption that matters most is that the values are non-negative. The evidence that would change my decision is a single negative value in a sample or in a validation pass over the input: if the data can contain negatives, the two-pointer method is invalid and I would use prefix sums with a deque, which is still O(n). I would also check that the input really is a stream, since a window method needs the buffered window to stay available.",
        ],
      },
    },
    "oral-cache-eviction": {
      opening: {
        Junior: "A cache keeps at most a fixed number of items and removes the least recently used one when it is full. Which operations should be fast, and why?",
        "Mid-level": "Which operations must an LRU cache support efficiently?",
        Senior: "Which operations must an LRU cache support efficiently when ten million lookups per second arrive from many threads, and what breaks first?",
      },
      answer: {
        Junior: [
          "Core idea: the cache needs get, put and eviction, each in constant time. A hash map from key to a node in a doubly linked list gives that: the map finds the node, and the list keeps items in recency order with the most recent at the front. A get moves its node to the front. A put adds or updates a node at the front and, when over capacity, removes the node at the back. Example with capacity 2: put a, put b, get a, put c. The back is b, so b is evicted and a and c remain.",
          "Cost: each operation is O(1) time and space is O(capacity). It stops working well when entries have very different sizes, because capacity then counts bytes and eviction may remove several items, and when many threads share one list, because every read now writes to the list.",
        ],
        "Mid-level": [
          "Core idea: get, put and remove must all be O(1) on average, and so must finding and removing the eviction victim. That means a hash map from key to node plus a doubly linked list ordered by recency. A get moves the node to the front, a put inserts or refreshes at the front, and a full cache evicts the tail and deletes its map entry. The two structures must always hold the same keys.",
          "Counterexample to a tempting shortcut: a map with a last-used timestamp finds a key quickly but needs an O(capacity) scan to find the oldest, and an array ordered by recency costs O(capacity) to move an item. Edge cases: capacity 1, an update of an existing key must refresh recency without growing the cache, and a get of a missing key must not change the order. Cost: O(1) time per operation and O(capacity) space.",
        ],
        Senior: [
          "Invariant: the list order equals recency order, and the map and list hold exactly the same keys. Maintaining that on every hit means every read writes, so one lock serializes ten million lookups per second. The first fix is sharding: hash keys to, say, 64 independent LRUs, which divides contention by 64 but makes eviction only approximately global. The second is to record hits in a small buffer and apply the recency updates in batches off the hot path, so reads stay mostly lock-free.",
          "The limiting resource at that rate is contention and cache misses, not asymptotic cost. Per entry, two 8-byte links plus a map slot of at least 8 bytes is about 24 bytes of overhead, so ten million entries cost about 240 MB before keys and values. If exact LRU order is not required, a CLOCK approximation uses one reference bit per entry and no list writes on a hit. Every get must at least read its entry, so Ω(1) per lookup is a lower bound, which the design already meets.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: capacity 2. Key a is read three times, then key b once, then key c arrives. Plain LRU evicts a, the least recent, even though it is popular. With frequency first, a has count 3 and b has count 1, so b is evicted even though it is newer. If b and another key d both had count 1, recency would decide, and the older of the two would go.",
        ],
        "Mid-level": [
          "Two plausible designs are a heap ordered by frequency and then recency, or buckets of keys per frequency, each bucket an LRU list, with a pointer to the lowest nonempty frequency. The heap costs O(log n) per access because counts change often. The buckets are O(1): an access moves a key from bucket f to f+1, and eviction takes the tail of the lowest bucket. I choose the buckets. A new key enters bucket 1 and resets the minimum frequency to 1.",
        ],
        Senior: [
          "The assumption that matters most is that past frequency predicts future use. It fails when popularity shifts, because an old popular key keeps a high count and blocks new keys. I would answer it with evidence: replay a production trace against both policies and compare hit rate. If frequency does not beat recency by a clear margin, I keep LRU. If it does but old keys linger, I add aging, for example halving all counts periodically.",
        ],
      },
    },
    "oral-versioned-arrays": {
      opening: {
        Junior: "An array supports set(i, v), snapshot(), and get(i, snapId) for old snapshots. How can you answer old reads without copying the whole array at every snapshot?",
        "Mid-level": "How can a client read an older array value without copying every snapshot?",
        Senior: "An array of ten million cells receives 100 million writes between periodic snapshots, and old snapshots must stay readable. How can a client read an older value without copying every snapshot?",
      },
      answer: {
        Junior: [
          "Core idea: a snapshot copies nothing; it increments a counter and returns the old number. For each index, keep a list of pairs of snapshot id and value in the order the writes happened. A set records the current snapshot id with the new value, replacing the last pair if it has the same id. To read an old value, find the last pair whose id is at most the requested id. Example: set(0,5), snapshot returns 0, set(0,6), snapshot returns 1. Reading index 0 at snapshot 0 gives 5, and at snapshot 1 gives 6.",
          "Cost: snapshot is O(1), set is O(1) amortized, and a read is O(log w) by binary search over the w pairs of that index. Space is proportional to the number of distinct writes, not to array size times snapshots. It stops working well when one index has a huge history and reads are frequent, or when memory is tight.",
        ],
        "Mid-level": [
          "Core idea: store a per-index history of sorted pairs of snapshot id and value, and make the snapshot an O(1) counter bump. A set overwrites the last pair if it belongs to the current snapshot, otherwise appends. A read binary searches for the greatest id not above the one requested, and returns the initial value, zero, if no earlier pair exists. Pairs stay sorted automatically because snapshot ids only increase.",
          "Counterexample: copying the array at each snapshot costs O(n) time and memory per snapshot, so 1,000 snapshots of a million cells copy a billion values, even if only ten cells changed. Cost here: O(1) snapshot, O(log w) read and O(total writes) space. Edge cases: reading a snapshot id that was never issued, and an index that was never written.",
        ],
        Senior: [
          "Invariant: within each index the pairs are strictly increasing in snapshot id, and for any issued snapshot the last pair at or before it is the value at the moment that snapshot was taken. Only the last write inside each snapshot interval matters, so entries per index are at most the number of snapshots in which it changed, not the number of writes. With 100 million writes spread over ten million cells that averages about 10 writes per cell, so a read is a binary search over a handful of pairs.",
          "The limiting resource at ten million cells is memory for the history. A pair with a 4-byte snapshot id and a 4-byte value is 8 bytes, so 100 million distinct writes would be 800 MB, and compacting same-interval overwrites shrinks that. Sparse indexes need a hash map or lazily created lists, so untouched cells cost nothing. If old snapshots are read rarely, spill old pairs to disk. Comparison search needs Ω(log w) steps, and a per-snapshot hash map would trade memory for O(1) reads.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: index 0 is written 1,000,000 times during 1,000 snapshots. Within each snapshot interval only the last write can ever be read back, so we keep one pair per interval: 1,000 pairs, not a million. A read of an old snapshot is a binary search over 1,000 pairs, about 10 steps. Without that compaction the history would hold a million pairs and use a thousand times the memory.",
        ],
        "Mid-level": [
          "Two plausible answers are to keep appending every write, or to overwrite within the same snapshot interval. I choose to overwrite, because the intermediate values are unobservable: no snapshot can ever read them. The other plausible structure is a persistent balanced tree for the whole array, which supports any snapshot in O(log n) per write but allocates new nodes on every write, so its memory is higher for this skew.",
        ],
        Senior: [
          "The assumption that matters most is that the hot index changes in only some intervals. If it changes in every interval, pairs equal the number of snapshots. With 100,000 snapshots a read is 17 steps and the history is 800 KB for that index, which is acceptable. Evidence that would change my decision is a read trace: if reads concentrate on the newest snapshots, add a small cache of the latest pair, and if the hot index must be read in constant time at any snapshot, use a persistent array.",
        ],
      },
    },
    "oral-linked-cycles": {
      opening: {
        Junior: "How can you tell whether a linked list loops back on itself without storing the nodes you have visited?",
        "Mid-level": "How could two pointers detect a cycle using constant memory?",
        Senior: "A linked list of ten million nodes in a memory-mapped file may contain a cycle, and extra memory is limited to a few kilobytes. How do you detect the cycle, and where does the walk spend its time?",
      },
      answer: {
        Junior: [
          "Core idea: run a slow pointer that moves one node at a time and a fast pointer that moves two. If the list ends, the fast pointer reaches the end and there is no cycle. If there is a cycle, both end up inside it, and the fast one gains one node on the slow one each step, so they meet. Example: 1→2→3→4→2. The slow and fast positions are (1,1), (2,3), (3,2), then (4,4), where they meet.",
          "Cost: O(n) time and O(1) space, against O(n) space for a visited set. Boundary cases: an empty list, and a single node pointing to null, have no cycle, and a single node pointing to itself is a cycle. It stops working if the list is modified while you walk it.",
        ],
        "Mid-level": [
          "Core idea: Floyd’s method. Both pointers start at the head, slow moves one step and fast moves two, checking for null before each fast move. If fast reaches null there is no cycle. Otherwise, once both are in a cycle of length λ, the distance between them changes by exactly one per step, so it reaches a multiple of λ within λ steps and they meet. Total work is O(μ+λ), where μ is the length of the tail before the cycle.",
          "Counterexample to a tempting shortcut: moving fast by three. In a cycle of length 2 where the pointers are one node apart, the gap changes by two each step and stays odd, so they never meet. Moving by two changes the gap by one, which cannot skip over zero. Cost: O(n) time and O(1) space.",
        ],
        Senior: [
          "Invariant: after t steps the slow pointer is t nodes from the head and the fast pointer is 2t nodes, so once both are in the cycle their gap changes by one per step and must reach zero within λ steps. Total steps are at most μ+λ ≤ 10 million, and each step is 3 pointer chases, so 3 × 10^7 chases. If each one is a CPU cache miss at about 100 ns, with the file already resident in memory, that is about 3 seconds.",
          "The limiting resource is memory latency, not space: the extra state is two pointers. Brent’s variant moves one pointer and compares it with a saved checkpoint that doubles in distance, which typically uses fewer chases. It still must follow up to μ+λ links, and any algorithm that reads each node needs Ω(n) time in the worst case. Detecting a cycle needs no mutation, so it is safe on a read-only mapped file, unlike methods that mark nodes.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: 1→2→3→4→5→3. The tail before the cycle has μ = 2 nodes, 1 and 2, and the cycle 3, 4, 5 has λ = 3. The pointers meet at node 4. Now move one pointer back to node 1 and advance both one step at a time: the positions are (2,5), then (3,3). They meet at node 3, the entry, after exactly μ = 2 steps.",
        ],
        "Mid-level": [
          "Two plausible answers are algebra on the distances, or a visited-set walk. The algebra: when they meet, slow has walked μ+k and fast has walked 2(μ+k) = μ+k+mλ, where k is how far into the cycle the meeting point is, so μ = mλ − k. Walking μ steps from the meeting point lands on the entry, and so does walking μ steps from the head. I choose the algebra because it keeps O(1) memory, while the visited set uses O(n).",
        ],
        Senior: [
          "The assumption that matters most is that the meeting came from standard Floyd stepping, so slow walked exactly μ+k and fast exactly twice that. With Brent’s method the relation differs, so I would first find the cycle length λ, then place one pointer λ nodes ahead of the other and advance both until they meet, which also needs O(1) memory. Evidence that would change my decision is any modification of the list during the walk, which would invalidate either approach.",
        ],
      },
    },
    "oral-interval-boundaries": {
      opening: {
        Junior: "Two bookings are written as a start time and an end time. When do they overlap, and what exactly do you compare?",
        "Mid-level": "When do two booking intervals overlap?",
        Senior: "A calendar service stores ten million bookings and must check each new booking for a conflict. When do two intervals overlap, and what structure answers the check quickly?",
      },
      answer: {
        Junior: [
          "Core idea: treat each booking as half-open, from its start up to but not including its end. Two bookings overlap exactly when each starts before the other ends: start1 < end2 and start2 < end1. Example: 9 to 11 and 10 to 12 overlap, since 9 < 12 and 10 < 11. The bookings 9 to 10 and 10 to 11 do not, since 10 < 10 is false.",
          "Cost: two comparisons, O(1) time and space. Test the boundary where one ends exactly when the other starts, a booking that contains another, and identical bookings. It stops working if an interval can be empty or reversed, so validate that start is less than end first.",
        ],
        "Mid-level": [
          "Core idea: with half-open intervals, a and b overlap exactly when a.start < b.end and b.start < a.end. Equivalently, they are disjoint exactly when one ends at or before the other starts. Check a booking against another in O(1) per pair, or against a sorted list by finding its neighbors.",
          "Counterexample to a tempting shortcut: checking only whether one booking’s start lies inside the other. With A = [1,10) and B = [3,4), A’s start 1 is not inside B, but B’s start 3 is inside A, so a one-sided check misses the overlap when the order is swapped. The two-comparison rule is symmetric. Cost: O(1) per pair. Test equality at both boundaries.",
        ],
        Senior: [
          "Invariant: the stored bookings are pairwise disjoint, so sorting by start also sorts by end. A new booking [s, e) then conflicts only if the nearest stored booking starting at or before s ends after s, or the nearest one starting at or after s starts before e. That means checking just the predecessor and successor of s in a sorted structure: O(log n) per check, about 24 comparisons for ten million bookings.",
          "The limiting resource at ten million bookings is memory and cache behavior. A sorted array of 16-byte pairs is 160 MB, binary search touches about 24 cache lines, and inserts into an array cost O(n), so use a B-tree or skip list for updates. If overlapping bookings were allowed, use an interval tree where each node stores the maximum end in its subtree, giving O(log n + k) for k reported conflicts. A comparison-based search needs Ω(log n) comparisons, so the sorted-neighbor check is optimal.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: 9 to 10 and 10 to 11. With half-open intervals the rule 9 < 11 and 10 < 10 returns false, so they do not overlap and the back-to-back booking is allowed. If the intervals were closed, the end 10 would belong to both and they would overlap. So the answer changes only through the convention, and I write a test that books 9 to 10 and then 10 to 11.",
        ],
        "Mid-level": [
          "Two plausible conventions are half-open, where touching is allowed, and closed, where touching counts as a conflict. I choose half-open because durations are end minus start, adjacent bookings tile the day with no gap or double count, and the check uses strict comparisons. If the product needs a cleaning buffer between bookings, I extend each end by the buffer instead of switching to closed intervals.",
        ],
        Senior: [
          "The assumption that matters most is that every writer compares times at one granularity and in one zone. If one source stores minutes and another seconds, or local time, touching bookings can look overlapping or gapped. I would normalize to integer UTC instants before the check. Evidence that would change my decision is a conflict report from production where adjacent bookings were rejected, which would point to a mixed convention, and I would audit the writers.",
        ],
      },
    },
    "oral-prefix-searches": {
      opening: {
        Junior: "A sorted list of lowercase words and a prefix: how would you count how many words start with that prefix?",
        "Mid-level": "How would you count matching prefixes in sorted words?",
        Senior: "A sorted dictionary of ten million words in any Unicode text is memory mapped, and the service answers many prefix-count queries. How would you count the words that start with a given prefix?",
      },
      answer: {
        Junior: [
          "Core idea: in sorted order, all words with a prefix are consecutive. Use binary search to find the first word that is at least the prefix and the first word that is at least the next prefix, made by raising the last letter by one. The count is the difference of the two positions. Example: ant, apple, apply, bat with prefix app. The first word at least app is apple, index 1. The first word at least apq is bat, index 3. The count is 2.",
          "Cost: two binary searches, O(m log n) time for prefix length m and n words, and O(1) space. Boundary cases: an empty prefix matches every word, a prefix that matches nothing gives two equal positions, and a prefix equal to a whole word counts that word.",
        ],
        "Mid-level": [
          "Core idea: a lower-bound binary search finds the first word not less than the prefix. The upper position is the first word not less than the smallest string greater than every word with that prefix. That string is the prefix with its last character incremented, carrying if the last character is already the maximum. The count is upper minus lower.",
          "Counterexample to a tempting shortcut: using the prefix plus z as the upper bound. With prefix app, the word appzebra starts with app but is greater than appz, so it falls outside the range and is missed. Cost: O(m log n) time and O(1) space. If no larger string exists, because every character is the maximum, the upper position is the end of the list.",
        ],
        Senior: [
          "Invariant: the file is sorted under the same byte-wise comparison the search uses. UTF-8 bytes compare in code point order, which keeps the ranges contiguous, whereas UTF-16 order differs for characters above the basic plane, so mixed comparators silently break contiguity. The upper bound is then the prefix with its last byte incremented with carry, and each binary search takes about 24 probes for ten million words, each comparing up to m bytes.",
          "The limiting resource at ten million words is page faults: each query touches about 48 scattered pages, so with a cold file it costs tens of milliseconds. An offsets array of 8 bytes per word is 80 MB. Keep the top levels of the search resident, or use a trie or finite-state transducer for compact prefix ranges. Comparison search needs Ω(log n) probes. Validate with a one-time pass that the file really is sorted under the chosen comparator before serving.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: for prefix az, the next prefix is b, because z is the last letter and carries into the a. For prefix app it is apq. The upper boundary is the first word at least that string, so az covers every word from az up to azzzz and stops before b. If the prefix were all the largest letters, such as zz, no larger string exists and the boundary is the end of the list.",
        ],
        "Mid-level": [
          "Two plausible boundaries are the prefix with a sentinel character appended, and the prefix with its last character incremented. The sentinel is unsafe because any character you choose can be exceeded by a real word, so appzebra beats appz. I choose incrementing: the incremented string is greater than every string that starts with the prefix and not greater than any larger string that does not. I test with high code points and with a prefix of all maximum characters.",
        ],
        Senior: [
          "The assumption that matters most is that the ordering is byte-wise or code-point order, not a locale collation. Under a collation that ignores case or accents, words with the prefix are still contiguous only if the same collation sorted the file and the increment is defined in that collation’s order, which is hard. Evidence that would change my decision: if the product needs locale-aware matching, I would store a normalized sort key, such as a case-folded form, and search on that.",
        ],
      },
    },
    "oral-top-k-ties": {
      opening: {
        Junior: "You need the three most frequent words from a list of one million words. Why might a heap beat sorting every count?",
        "Mid-level": "When would you choose a heap over sorting all frequency counts?",
        Senior: "You need the top 100 of ten million distinct keys with their counts, and the question repeats as counts change. When would you choose a heap over sorting all counts?",
      },
      answer: {
        Junior: [
          "Core idea: first count each word in a map. Then keep a min-heap of size k holding the best k seen so far. Each new count is compared with the heap top, which is the weakest kept item, and replaces it if it is larger. Example: counts a4, b1, c3, d2 with k = 2. The heap takes a4 and b1, then c3 replaces b1, then d2 does not beat the top, 3. The result is a and c.",
          "Cost: with d distinct words, O(d log k) time and O(k) heap space, against O(d log d) to sort everything. It stops helping when k is close to d, and it needs a rule for ties when the cut-off count is shared by several words.",
        ],
        "Mid-level": [
          "Core idea: sorting all d counts costs O(d log d), while a size-k min-heap costs O(d log k) and uses only O(k) extra space. Keep the k best with the weakest at the top, so each new item is compared once and replaces the top only if it ranks higher. The heap wins when k is much smaller than d, and loses when you need the whole order or k is close to d.",
          "Counterexample: ties at the boundary. With k = 2 and counts a3, b3, c3, any two of the three are valid by count, so the answer is not deterministic unless I rank by count and then by a secondary key such as the word. The comparator must be the full ordering, not just the count. Cost: O(d log k) time and O(k) heap space, plus the count map.",
        ],
        Senior: [
          "Invariant: the heap holds the k best of the keys seen so far under a total order of count and then key, and each new key can only displace the weakest. For 10^7 distinct keys and k = 100 that is 10^7 comparisons against the top, with only about k ln(d/k) ≈ 1,150 replacements on random order, since a key replaces the top only if it beats the current threshold. Sorting everything costs about 2.3 × 10^8 comparisons.",
          "The limiting resource is the count map, not the heap: ten million entries at about 25 bytes each is roughly 250 MB, while the heap is 100 entries. Quickselect would also find the top k in O(d) average time. If keys are hash-partitioned across shards, each shard’s top 100 is enough, and merging the shard results is exact, because every key’s full count lives in one shard. Reading every count is an Ω(d) lower bound.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: k = 2, counts a3, b3, c3, and the rule is higher count first, then alphabetical. The ranking is a, b, c. The heap root must be the worst kept item. After a and b the root is b, since b ranks below a. When c arrives, it ties on count but ranks below b, so it does not replace the root. The answer is a and b. If the rule replaced on equal counts, c would wrongly evict b.",
        ],
        "Mid-level": [
          "Two plausible tie rules are to evict the most recently inserted of the tied items, or to evict by the declared secondary key. I choose the declared secondary key, because insertion order depends on arrival order and makes the answer unrepeatable. The heap comparator is the tuple of count and then the reversed secondary key, so the root is always the lowest-ranked kept item. I test with all counts equal.",
        ],
        Senior: [
          "The assumption that matters most is that the secondary ordering is a fixed total order. If the tie-break is recency, a key’s rank changes when it is updated, so the heap needs updates through lazy deletion or an indexed heap, and results depend on update timing. Evidence that would change my decision is the share of boundary ties in production: if few counts tie at rank k, the tie rule hardly matters, and if many do, I would define it explicitly and test it on replayed data.",
        ],
      },
    },
    "oral-connected-components": {
      opening: {
        Junior: "In an undirected graph, how would you check that one group of connected nodes is complete, meaning every pair in it shares a direct edge?",
        "Mid-level": "How can you tell whether a connected component is complete?",
        Senior: "A graph has ten million vertices and 100 million undirected edges. How can you tell which connected components are complete, meaning every pair of vertices is directly linked?",
      },
      answer: {
        Junior: [
          "Core idea: find the group with a graph search, then count its vertices v and its distinct edges e. A complete group of v vertices has exactly v(v−1)/2 edges. Example: a triangle has v = 3 and e = 3, and 3×2/2 = 3, so it is complete. A path of three vertices has e = 2, which is not 3. Count each edge once, not once per endpoint.",
          "Cost: O(V+E) time and O(V) space to search and count. Boundary cases: a single isolated vertex has 0 edges and 0 = 1×0/2, so it counts as complete. A self-loop is not an edge between two different vertices and should be ignored.",
        ],
        "Mid-level": [
          "Core idea: label components with union-find or breadth-first search, count vertices v and distinct edges e per component, and test e = v(v−1)/2. Because there are no edges between components, counting each edge under the component of either endpoint is enough. Union-find with path compression makes labeling near-linear, and a final pass over the edges increments a counter at each edge’s root.",
          "Counterexample to a tempting shortcut: skipping deduplication. A path a–b–c with the edge a–b listed twice has v = 3 and e = 3, which equals 3×2/2, so it looks complete, yet a and c are not linked. Self-loops also need to be ignored. Cost: near-linear time and O(V) space for parents and counters, plus whatever you use to deduplicate edges.",
        ],
        Senior: [
          "Invariant: a component is complete exactly when its number of distinct edges equals v(v−1)/2. Label components with union-find over 4-byte arrays, 40 MB for parents and 40 MB for sizes. A size filter removes most work: with at most 10^8 edges, a complete component can have at most 14,142 vertices, since 14,142×14,141/2 is about 99,991,000 and 14,143 vertices would need over 100,005,000 edges. Any larger component is immediately incomplete.",
          "Only the small components then need their edges deduplicated, by sorting each component’s normalized pairs or using a hash set, which keeps memory far below sorting all 100 million pairs at 8 bytes each, 800 MB. The limiting resource is that edge pass and the duplicate check, about 10^8 operations, a few seconds. Every edge can decide a component’s status, so reading all edges is an Ω(E) lower bound.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: vertices a, b and c with edges a–b, a–b and b–c. The component has v = 3 and the count e = 3, which equals 3×2/2, so the test says complete. But a and c are not linked. The argument assumed each edge counts once, and the duplicate stood in for the missing a–c edge. Fix it by dropping repeated edges, for example by storing each edge as an ordered pair with the smaller endpoint first.",
        ],
        "Mid-level": [
          "Two plausible fixes are to deduplicate by sorting normalized pairs, or to use a hash set of pairs. Sorting costs O(E log E) time with predictable memory and can run from disk. A hash set is O(E) expected time but uses much more memory per pair. I choose sorting when memory is tight, and a hash set when the edges fit comfortably. Either way I normalize each edge with the smaller endpoint first and ignore self-loops.",
        ],
        Senior: [
          "The assumption that matters most is that the edge list has at most 10^8 entries, because the bound of 14,142 vertices depends on it. Evidence that would change my decision: if the real list were larger, the bound grows with the square root of twice the edges, so I would recompute it. If duplicates are rare, I would deduplicate only the components that pass the size and edge-count test first.",
        ],
      },
    },
    "oral-graph-traversal": {
      opening: {
        Junior: "When does breadth-first search find the shortest route between two nodes, and what does shortest mean here?",
        "Mid-level": "When does breadth-first search find the cheapest route?",
        Senior: "On a road graph of ten million nodes, when does breadth-first search find the cheapest route, and what do you use when it does not?",
      },
      answer: {
        Junior: [
          "Core idea: breadth-first search explores nodes in order of how many edges they are from the start, so the first time it reaches the target it has used the fewest edges. That equals the cheapest route only when every edge costs the same. Example: A–B costs 1, B–D costs 1, and A–D costs 5. Breadth-first search returns A–D with one edge, but the cheapest route A–B–D costs 2.",
          "Cost: O(V+E) time and O(V) space. It stops working as a cheapest-route method whenever edge costs differ, and for those graphs you need a method that uses the costs, such as Dijkstra’s algorithm.",
        ],
        "Mid-level": [
          "Core idea: breadth-first search finds the route with the fewest edges, so it finds the cheapest route exactly when all edge costs are equal and positive, since cost is then proportional to edge count. The queue holds nodes in nondecreasing hop count, and the first discovery of a node is at its minimum hop count.",
          "Counterexample: edges A–D cost 5, A–B cost 1 and B–D cost 1. Breadth-first search finds A–D with one hop, cost 5, while A–B–D costs 2. With unequal non-negative costs use Dijkstra with a priority queue, O((V+E) log V). Cost of the plain search: O(V+E) time and O(V) space.",
        ],
        Senior: [
          "Invariant: breadth-first search dequeues nodes in nondecreasing hop count, so its distances are cheapest-cost distances only for a uniform edge cost. For a road graph with travel times, use Dijkstra, whose invariant is that when a node is popped its distance is final, because all edge costs are non-negative. With 10 million nodes and about 25 million edges, a binary heap costs on the order of 8 × 10^8 elementary steps, a few seconds.",
          "The limiting resource is memory traffic: a distance array of 4 bytes per node is 40 MB, adjacency in compressed arrays is about 100 MB for targets and 100 MB for 4-byte weights, and a lazy-deletion heap can hold up to E entries. For repeated queries, preprocessing such as contraction hierarchies cuts a query to milliseconds, and bidirectional Dijkstra roughly halves the explored area. If weights are small integers up to C, Dial’s bucket queue gives O(E + V·C) time.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: A–D costs 1 directly, but A–B, B–C and C–D all cost 0. Breadth-first search by hops picks A–D, one hop at cost 1, yet the three-hop route costs 0. Hop count and cost no longer agree. The fix for edges that cost 0 or 1 is a double-ended queue: push the neighbor at the front for a 0-cost edge and at the back for a 1-cost edge.",
        ],
        "Mid-level": [
          "Two plausible fixes are Dijkstra, which handles any non-negative cost, and 0-1 breadth-first search, which handles only costs of 0 or 1. I choose 0-1 search when costs are exactly 0 or 1, because it runs in O(V+E) with a double-ended queue and no heap. Its invariant is that the queue holds nodes at distance d followed by nodes at distance d+1. If costs vary beyond 0 and 1, I use Dijkstra.",
        ],
        Senior: [
          "The assumption that matters most is that costs are non-negative. A negative edge breaks Dijkstra’s finality argument, and I would use Bellman-Ford or a potential-based reweighting instead. Evidence that would change my decision is a validation pass: if the data contains any negative or missing travel time, fail the load. Zero-cost edges alone keep Dijkstra correct, as long as I mark nodes as final when popped so zero-cost cycles cannot loop.",
        ],
      },
    },
    "oral-binary-search": {
      opening: {
        Junior: "In a sorted array, what lets binary search throw away half the array at each step?",
        "Mid-level": "Which property lets you discard half the search space?",
        Senior: "You must find the smallest capacity that lets a job finish by its deadline, where capacity can be up to 10^15 and each trial pass reads ten million items. Which property lets you discard half the search space, and how many trials do you need?",
      },
      answer: {
        Junior: [
          "Core idea: the array is sorted, so comparing the target with the middle element tells you which half cannot hold it. If the middle is smaller than the target, everything left of it is smaller too, so discard that half. Example: find 7 in 1, 3, 5, 7, 9. The middle is 5, which is less than 7, so keep the right half, 7 and 9. Its middle is 7, which matches.",
          "Cost: each step halves the range, so O(log n) time and O(1) space. Boundary cases: an empty array, a target smaller or larger than every element, and a target that is missing. Compute the middle as low plus half the distance to avoid overflow. It stops working when the data is unsorted.",
        ],
        "Mid-level": [
          "Core idea: the real requirement is a monotone predicate that is false on a prefix of the range and true afterwards. Checking the middle then says which side contains the boundary. A sorted array and a target is one case, with the predicate element ≥ target. The same idea works on answers, such as the smallest speed that completes a task in time, as long as more speed never hurts.",
          "Counterexample: on a non-monotone predicate, such as testing the array 3, 1, 4, 1, 5 for a value, checking the middle tells you nothing about either side. Cost: O(log R) predicate calls for a range of size R, each costing whatever the check costs. Keep the loop invariant: the boundary lies in the half-open range from low to high.",
        ],
        Senior: [
          "Invariant: the predicate feasible(capacity) is monotone, because more capacity can never make a job miss a deadline it met with less. Keep low as infeasible or untested and high as feasible, so the answer stays between them. The range up to 10^15 is about 2^49.8, so the search needs at most 50 trials. Each trial reads ten million items, so about 5 × 10^8 item visits in total.",
          "The limiting resource is the trial cost, not the search. Each pass is about 10^7 simple steps, tens of milliseconds, so 50 passes take about a second, and 10^15 needs 64-bit integers because it exceeds 32-bit range. If monotonicity is in doubt, for example because of scheduling anomalies, verify it on sampled capacities before relying on it. A yes-or-no oracle needs Ω(log R) trials, so 50 is optimal for that range.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: search for 2 in 1, 2, 2, 2, 3 using the predicate element ≥ 2 and a half-open range 0 to 5. The middle index 2 holds 2, which satisfies the predicate, so keep the left side including it: high = 2. Middle index 1 holds 2: high = 1. Middle index 0 holds 1, which fails: low = 1. The range is empty at index 1, which holds 2, the first match.",
        ],
        "Mid-level": [
          "Two plausible answers are to find any match and walk left, or to search for the lower bound with the predicate element ≥ target. The walk is O(n) when many duplicates exist, for example a million copies of the target. I choose the lower bound, which stays O(log n) and also returns the insertion point when the value is missing, so I check afterward that the element there equals the target.",
        ],
        Senior: [
          "The assumption that matters most is that the data really is sorted, so the predicate is monotone across duplicates. Evidence that would change my decision: a single out-of-order record, which I would detect with a validation pass that confirms each value is at least its predecessor, an O(n) check, and fail closed instead of returning a wrong first match. For the capacity search, the equivalent evidence is a counterexample where more capacity finishes later.",
        ],
      },
    },
    "oral-stream-processing": {
      opening: {
        Junior: "You read records one at a time and cannot rewind. How can you pick one record at random without knowing how many there will be?",
        "Mid-level": "How would you sample a record from a stream of unknown size?",
        Senior: "You read ten million records once and cannot rewind. How would you sample 1,000 of them uniformly at random without knowing the stream length in advance?",
      },
      answer: {
        Junior: [
          "Core idea: keep one chosen record. Keep the first record. When the i-th record arrives, replace the chosen one with it with probability 1/i. At the end every record has had an equal chance. Example with records a, b, c: a is kept, then b replaces it with probability 1/2, then c replaces whichever is kept with probability 1/3. The chance that a survives is 1/2 × 2/3 = 1/3, which matches b and c.",
          "Cost: O(1) time per record and O(1) space, plus one random number per record. Boundary cases: an empty stream returns nothing, and a one-record stream returns that record. It stops working if you need k records or weighted choices, and it needs a random source that is uniform and independent of the data.",
        ],
        "Mid-level": [
          "Core idea: reservoir sampling of size 1. Hold the first record. For the i-th record, counting from 1, draw a random integer from 1 to i and replace the held record if it equals i, which happens with probability 1/i. One pass, constant memory, and no need to know the length.",
          "Counterexample to a tempting shortcut: replacing with probability 1/2 every time. For three records, a is kept with probability 1/4, b with 1/4, and c with 1/2, which is not uniform. Cost: O(n) time and O(1) space. Edge cases: an empty stream, and a stream of one record.",
        ],
        Senior: [
          "Invariant: after i records, each of them is in the reservoir of size k with probability k/i. Fill the reservoir with the first k records. For record i > k, draw a random integer j from 1 to i, and if j ≤ k replace slot j. The new record is kept with probability k/i. An old record survives with probability 1 − 1/i, so its overall chance becomes k/(i−1) × (i−1)/i = k/i.",
          "At ten million records the cost is one random draw per record, 10^7 draws, which is trivial, and memory is 1,000 records. Skipping ahead, as in Algorithm L, needs only about k(1 + ln(n/k)), roughly 10,000 random numbers, which matters when skipping over records is cheap but is only possible if the stream can be skipped without reading it. Reading the stream is otherwise an Ω(n) lower bound. Test uniformity by running many samples and comparing counts.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: three records. The chance that a is the final choice is 1 × (1 − 1/2) × (1 − 1/3) = 1/3. For b it is 1/2 × (1 − 1/3) = 1/3. For c it is 1/3. All are equal. With a fourth record, the fourth is chosen with probability 1/4, and each of the first three survives the last step with probability 3/4 times their 1/3, which is 1/4.",
        ],
        "Mid-level": [
          "Two plausible proofs are telescoping the product, or induction. Telescoping: record i survives with probability (1/i) × (i/(i+1)) × … × ((n−1)/n) = 1/n. Induction: if each of the first i−1 records is held with probability 1/(i−1), each stays with probability 1/(i−1) × (1 − 1/i) = 1/i, and the new one is held with probability 1/i. I choose induction, because it also extends to the k-record version.",
        ],
        Senior: [
          "The assumption that matters most is that the random draws are uniform, independent, and not correlated with record content or order. The proof holds for any stream order, but a biased generator breaks it. Evidence that would change my decision: a statistical check. Run the sampler many times on a small known stream, count how often each position is chosen, and compare the counts with the expected k/n using a chi-square test.",
        ],
      },
    },
    "oral-prefix-sums": {
      opening: {
        Junior: "You are asked for the sum of many ranges of a fixed list of numbers. Why would you precompute running totals?",
        "Mid-level": "When would you precompute running totals?",
        Senior: "Ten million values receive 100 million range-sum queries mixed with 1 million point updates. When would you precompute running totals, and what do you use instead if updates are frequent?",
      },
      answer: {
        Junior: [
          "Core idea: precompute prefix[i], the sum of the first i values. Then the sum of any range is a subtraction, prefix[end] − prefix[start], with no loop over the range. Example: values 3, 1, 4, 1, 5 give prefix 0, 3, 4, 8, 9, 14. The sum of the middle three values, 1, 4, 1, is prefix[4] − prefix[1] = 9 − 3 = 6.",
          "Cost: building takes O(n) time and O(n) space, and each query is O(1), against O(n) per query without it. It pays off when queries far outnumber changes. It stops working when values change, because one update changes every later total.",
        ],
        "Mid-level": [
          "Core idea: with many range queries on data that rarely changes, spend O(n) once to build prefix sums, then answer every range in O(1) with a subtraction. Use a leading zero so a range starting at index 0 needs no special case. Break-even is a handful of queries, since each uncached query would cost the length of its range.",
          "Counterexample: after a point update, every later prefix is wrong. Updating the third value of 3, 1, 4, 1, 5 from 4 to 10 adds 6 to all prefixes from that point on, so a rebuild is O(n) per update. Cost: O(n) to build, O(1) per query and O(n) space. Use 64-bit totals if values can be large.",
        ],
        Senior: [
          "Invariant: prefix[i] equals the sum of the first i values, so a range sum is a difference of two entries. With 1 million updates, each an O(n) rebuild at 10^7 steps, the total is 10^13 operations, far too slow. A Fenwick tree stores partial sums so that both an update and a prefix query touch about log2 n ≈ 24 nodes, and a range sum is two prefix queries.",
          "The limiting resource is query throughput: 10^8 queries × 2 × 24 node visits is about 4.8 × 10^9 steps, several seconds, and the 64-bit tree takes 80 MB for ten million values. If the workload alternates phases, rebuilding a plain prefix array between phases costs 10^7 per rebuild and gives O(1) queries. Dynamic prefix sums have a known lower bound of Ω(log n) per operation in the cell-probe model, so the Fenwick tree is optimal up to a constant factor. Use 64-bit sums, since totals can exceed 2^31.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: values 3, 1, 4, 1, 5 with prefix totals 0, 3, 4, 8, 9, 14. Changing the third value from 4 to 10 makes totals 8, 9 and 14 wrong, so I would rewrite three entries, and for ten million values up to ten million entries. A Fenwick tree changes only about log2 n nodes, which is about 24 for ten million values.",
        ],
        "Mid-level": [
          "Two plausible structures are a Fenwick tree and a segment tree. Both give O(log n) updates and range sums. The Fenwick tree needs n cells and a few lines of code, while the segment tree needs about 2n and supports other operations such as minimum. I choose the Fenwick tree because the only need is sums, and it is smaller and faster in practice. I would switch if I needed range updates or minimums.",
        ],
        Senior: [
          "The assumption that matters most is the ratio of queries to updates. Here it is 100 to 1, so a rebuild-based plan loses and a log-time structure wins, but if updates arrive in batches between query phases, rebuilding once per batch is cheaper. Evidence that would change my decision: a trace of the operation mix. If updates cluster in time, I would batch them. If they stay interleaved, I keep the Fenwick tree.",
        ],
      },
    },
  },
};
