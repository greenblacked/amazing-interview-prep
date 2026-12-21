// Level-specific openings and model answers for Low-level design.
export default {
  complete: true,
  practical: {
    "a-safe-file-walker": {
      opening: {
        Junior: "Design a file walker for a folder tree of at most 100 entries. A caller passes a root path and chooses whether symbolic links are followed, and expects a deterministic, sorted-per-folder order.",
        "Mid-level": "Design a file traversal API with optional symbolic-link following. Callers need deterministic output and bounded traversal.",
        Senior: "Design a file traversal API with optional symbolic-link following for callers of an existing walk method that returns a list. Trees reach five million entries, one directory can hold a million names, and other processes rename files during a walk. Output must stay deterministic and memory bounded.",
      },
      answer: {
        Junior: [
          "Modelling choice: one small Walker class with a single public method and plain data for results. Signatures: walk(root: String, followLinks: Boolean): List<Entry>, where Entry has path: String and kind: FILE, DIRECTORY or LINK. Invariant: entries appear depth-first, with the names in each folder sorted, and no directory is entered twice. Trace: root holds file a and folder b, and b holds file c. walk(“root”, false) returns root/a, root/b and root/b/c, in that order, because the names in each folder are sorted before the folder is entered.",
          "Invalid input: walk(“missing”, false) must fail with a NotFoundError that names the path. It must not return an empty list, because an empty list would look like an empty folder, which correctly returns an empty list. With followLinks set and a link root/b/up that points back to root, the walker remembers each directory’s real identity, lists the link as a LINK entry, and does not enter it again. Test all three cases.",
        ],
        "Mid-level": [
          "Modelling choice: separate the policy from the traversal. Interfaces: WalkPolicy has followLinks, maxDepth and maxEntries, and Visitor has onEntry(entry) and onError(path, error). Walker.walk(root, policy, visitor) returns a WalkSummary with counts and a stoppedEarly flag. Sketch: an explicit stack of frames, each holding a sorted listing and a cursor. Before entering a directory, resolve its real identity, the device and inode pair, and skip it when that identity is already on the stack.",
          "Invariant: the identities on the stack are pairwise distinct, so depth is bounded by the number of distinct directories and no cycle can loop forever. Output order is the sorted order of each listing, so it is deterministic. State transition test: create a link up inside a folder that points to the root, follow links, and assert that the root’s children appear once, one cycle is reported through onError, and walk returns normally. Add an unreadable folder: it is reported and its siblings are still visited.",
        ],
        Senior: [
          "Keep walk(root) unchanged and add walk(root, policy), which returns a lazy sequence of results, each an Entry or a WalkError. The old method calls the new one with a default policy that does not follow links, collects entries and throws on the first error, so no existing caller changes behavior. At five million entries a list of paths at about 100 bytes each costs 500 MB, so new callers must stream. Add maxEntriesPerDirectory, for example 1,000,000, because sorting that many names at about 50 bytes each costs 50 MB and bounds each frame.",
          "Hazards: entries vanish or change between listing and stat, so a missing entry is a vanished notice and not a failure of the whole walk. A directory can be swapped for a link after the identity check, so open it without following links and compare the identity of the opened handle. A visitor that calls walk on the same instance must be safe, so all state lives in a per-call object. Cycle checks use only the current path, at most 128 frames, not a set of every directory seen.",
          "Failure interleaving test: list a folder holding x and y, delete y before the walker reaches it, and assert the result has x, one vanished notice for y, and no exception. Second test: replace folder d with a link to the root between the identity check and the open, and assert the walk reports d as changed and does not recurse. Before release, run the old callers’ fixtures against the new implementation as a contract test.",
        ],
      },
    },
    "eviction-without-coupling": {
      opening: {
        Junior: "Design a cache that holds at most three string entries and can evict either the least recently used entry or the oldest inserted entry. Callers use get and put.",
        "Mid-level": "Design a fixed-size cache whose eviction policy can change between LRU and FIFO.",
        Senior: "Design a fixed-size cache whose eviction policy can change between LRU and FIFO. Two thousand existing call sites use get and put, 50,000 operations per second arrive from many threads, and each cache must pick its policy without redeploying callers.",
      },
      answer: {
        Junior: [
          "Modelling choice: a Cache that owns the entries and a policy object that only decides the victim. Signatures: Cache(capacity: int, policy: EvictionPolicy), get(key: String): String or null, and put(key: String, value: String): void. Invariant: the cache never holds more than capacity entries. Trace with capacity 2: put a, put b, get a, put c. FIFO evicts a, the oldest inserted, and keeps b and c. LRU evicts b, because a was read after b was inserted.",
          "Invalid input: Cache(0, policy) and Cache(-1, policy) throw IllegalArgument, and put with a null key is rejected without changing the cache. A get of a missing key returns null and changes nothing. Test the trace above once per policy, so the same calls give different, correct results.",
        ],
        "Mid-level": [
          "Interface: EvictionPolicy has onInsert(key), onAccess(key), onRemove(key) and victim(): key. The cache calls the policy after every map change. LRU moves the key to the front on onAccess. FIFO ignores onAccess and keeps the original insertion position even when a key is updated. Sketch: put checks whether the key exists, stores the value, calls onInsert or onAccess, and when size exceeds capacity removes victim() from the map and calls onRemove.",
          "Invariant: the policy tracks exactly the keys in the map. State transition test with capacity 2 under FIFO: put a, put b, put a again with a new value, put c. The update must not refresh a, so a is evicted and b stays. Under LRU the same calls evict b. Add a test that a removed key is gone from both the map and the policy, so victim() never returns a missing key.",
        ],
        Senior: [
          "Keep get and put exactly as they are and add a constructor that takes a policy. The old constructor keeps today’s behavior, LRU, so none of the 2,000 call sites changes. Allow a policy swap only through a method that rebuilds the new policy’s order from the current keys while holding the lock. At 50,000 operations per second and about 1 microsecond of work per locked operation, one lock is busy about 5 percent of the time, so sharding is not yet needed.",
          "Hazards: LRU mutates order on every get, so reads need the lock too. A policy callback that calls back into the cache would deadlock or reorder entries, so callbacks receive keys only and the cache rejects reentrant calls. An eviction listener runs after the lock is released. If a policy throws in onInsert after the map insert, undo the insert so the two never disagree.",
          "Failure interleaving test: capacity 2 holds a and b. Thread 1 puts c and thread 2 puts d, and a controlled scheduler pauses each between victim() and the removal. After both finish, the map has exactly 2 keys and the policy tracks the same 2. Run it under both policies, then run the old call sites’ tests unchanged.",
        ],
      },
    },
    "parking-allocation": {
      opening: {
        Junior: "Design a small parking garage of at most 20 spaces that takes motorcycles, cars and vans. A van may use three adjacent compact spaces. A driver enters and gets a ticket, then exits and pays a fee calculated from the elapsed time.",
        "Mid-level": "Design a parking garage model with motorcycle, car and van spaces, where a van may use three adjacent compact spaces. Support entry, exit and fee calculation from elapsed time.",
        Senior: "Design a parking garage model with motorcycle, car and van spaces, where a van may use three adjacent compact spaces. Support entry, exit and fee calculation from elapsed time. Three garages share one service, 50 entry lanes issue about 20 tickets per second at peak, and 30 existing callers use enter(vehicle) and exit(ticketId) and expect the fees they see today.",
      },
      answer: {
        Junior: [
          "Modelling choice: a Garage that owns a fixed list of spaces, each with an index, a size (MOTORCYCLE, COMPACT or LARGE) and either no ticket or the ticket that holds it. A motorcycle fits any space, a car fits a compact or large space, and a van fits one large space or three adjacent compact spaces. Signatures: enter(vehicle: Vehicle, at: long): Ticket or null, and exit(ticketId: String, at: long): long, which returns the fee in cents, with times in seconds. Invariant: a space belongs to at most one ticket. Trace: a van enters while compact spaces 4, 5 and 6 are free. Its ticket lists 4, 5 and 6, and no other vehicle gets them until the van exits.",
          "Invalid input: exit with an unknown or already used ticket id throws a clear error and charges nothing. An exit time before the entry time is rejected. enter returns null when no fitting space is free, and leaves every space unchanged. Fee: elapsed time rounded up to whole minutes, times 5 cents, so 61 minutes costs 305 cents and 61 minutes 1 second costs 310 cents. Test the van trace, a full garage, and a second exit with the same ticket.",
        ],
        "Mid-level": [
          "Modelling choice: keep the layout apart from the tickets. Interfaces: Layout holds the spaces and their neighbours and answers findSlot(kind): a list of space ids, or empty. Garage holds the open tickets and a Clock, and FeePolicy has feeCents(entry, exit, kind). Sketch: enter asks the layout for a slot, marks all its spaces taken in one step, and stores a Ticket with that list. For a van, findSlot first looks for a free large space, then scans each row of compact spaces for three consecutive free ones, because neighbours must be adjacent in the same row.",
          "Invariant: every space belongs to at most one open ticket, and the taken spaces are exactly the union of the open tickets’ lists. State transition test: compact spaces 1, 2 and 3 are free and a car takes space 2. A van must not be given 1, 2 and 3, and gets 4, 5 and 6 instead. Boundary tests: a van with only two adjacent compact spaces free is refused, and exit frees all three spaces together. Fee test with a fake clock: 59, 60 and 61 minutes round as the policy states, and a second exit with the same ticket fails.",
        ],
        Senior: [
          "Keep enter(vehicle) and exit(ticketId) with their current signatures and fee results, and add overloads that take an explicit clock. The old calls delegate to the new path with the system clock, so the 30 call sites do not change. Move the fee rule into a FeePolicy that is a pure function of entry time, exit time and vehicle kind, and run a contract test against recorded tickets before switching, so every fee still matches today’s value. At 20 tickets per second a lock held for microseconds is idle almost all the time, so use one lock per garage and not one per space.",
          "Hazards: a van’s three-space search and a car’s single-space search can pick overlapping spaces if each reads the layout separately. Find and claim must therefore run as one step under the garage lock, and a partial claim must never be visible, so if the third claim fails the first two are released. A ticket keeps its spaces until exit, even if one is closed for repairs. Entry and exit are UTC instants from one injected Clock, because tickets outlive restarts and cross hosts; monotonic time is process-local and only suits durations such as lock timeouts. An exit before its entry is rejected. Exit is idempotent by ticket id, so a retried exit returns the same fee and never frees a space twice.",
          "Failure interleaving test: a van and a car enter at the same moment with exactly three compact spaces free, and a scheduler pauses each after it finds its slot. After both resume, exactly one succeeds, the other returns null, no space belongs to two tickets, and the taken count is correct. Second test: force the third claim of a van to fail, and assert the first two spaces are free again. Third test: two exits of one ticket race, and the fee is charged once and the spaces are freed once.",
        ],
      },
    },
    "notification-channels": {
      opening: {
        Junior: "Define an API that sends a message by email or by text message. Each send ends in one of three outcomes: delivered, failed but worth retrying, or failed for good.",
        "Mid-level": "Define an API for email and SMS delivery supporting retryable and permanent outcomes.",
        Senior: "Define an API for email and SMS delivery supporting retryable and permanent outcomes. Eight providers sit behind it, 300 messages per second leave at peak, and 40 existing callers catch one exception type from send.",
      },
      answer: {
        Junior: [
          "Modelling choice: make the outcome part of the return value, so callers cannot ignore it. Signatures: interface Channel with send(message: Message): Result, where Result is Sent(id), Retryable(reason, retryAfterSeconds) or Permanent(reason). Invariant: every provider answer maps to exactly one of the three results. Trace: EmailChannel.send with a message to a@x.com, and the provider answers success, so the result is Sent(“m1”).",
          "Invalid input: an address with no @ sign returns Permanent(“invalid address”) without calling the provider, because retrying cannot fix it. A provider answer of 503 returns Retryable with a retry delay. Test both, plus an SMS to a number with letters, which is also permanent.",
        ],
        "Mid-level": [
          "Interfaces: Channel with send(message): Result, and a ProviderAdapter per vendor that translates raw answers. The adapter owns the classification table: timeouts, 429 and 5xx become Retryable, other 4xx become Permanent. A NotificationService picks the channel by message kind and runs a retry policy of at most 3 attempts, waiting for retryAfter when it is given. Each message carries an id that the adapter sends to the provider as an idempotency key.",
          "Invariant: classification is total, so no raw answer is left unmapped, and a Permanent result is never retried. State transition test with a fake provider: answers Retryable, Retryable, then Sent produce exactly 3 provider calls and a final Sent. A first answer of Permanent produces exactly 1 call. A fourth Retryable stops at 3 attempts and returns the last Retryable result.",
        ],
        Senior: [
          "Keep send(message) throwing NotificationException so the 40 callers keep working, and add trySend(message): Result for new code. The old method calls trySend, returns normally on Sent, and throws RetryableException or PermanentException, both subclasses of the old type, so existing catch blocks still match. Count uses of the old method in logs, so migration can be tracked. Eight providers need eight adapters, each tested against one shared table of classification fixtures.",
          "Hazards: a timeout may mean the provider accepted the message, so a retry without an idempotency key can send twice. Pass the message id as the key and treat a duplicate answer as Sent. At 300 messages per second with up to 3 attempts, the worst case is 900 provider calls per second, so add per-provider rate limits and a circuit breaker that opens after repeated Retryable results. A result listener must not call send for the same message.",
          "Failure interleaving test: a fake provider accepts the first call but drops its response. The service times out, retries with the same id, and the provider answers duplicate. Assert exactly one delivery on the provider and a final Sent. Second test: the breaker opens mid-batch, and the remaining messages return Retryable without provider calls.",
        ],
      },
    },
    "a-clock-for-leases": {
      opening: {
        Junior: "Design an in-process lease manager. A holder acquires a named lease for a number of milliseconds, may renew it, and the lease ends when its time runs out.",
        "Mid-level": "Design an in-process lease manager with acquisition, renewal, and expiry. A stale holder must not release a newer lease.",
        Senior: "Design an in-process lease manager with acquisition, renewal, and expiry. A stale holder must not release a newer lease. It guards 100,000 named resources, 2,000 acquire calls arrive per second, and 40 existing callers use release(name) with no token.",
      },
      answer: {
        Junior: [
          "Modelling choice: a clock passed into the manager, so time is controlled in tests, and a Lease value that carries a token. Signatures: Clock.nowMillis(): long, acquire(name: String, holder: String, ttlMillis: long): Lease or null, renew(lease: Lease, ttlMillis: long): boolean, release(lease: Lease): boolean. Invariant: at most one live lease exists per name. Trace: at time 0 acquire(“job”, “A”, 1000) returns a lease with token 1 that expires at 1000. At time 500 acquire(“job”, “B”, 1000) returns null.",
          "Invalid input: a ttl of 0 or less throws IllegalArgument, and an empty name is rejected. A lease is live while now is less than its expiry, so at time 1000 the lease from the trace is already expired and B can acquire it. Test the trace at times 500, 999 and 1000.",
        ],
        "Mid-level": [
          "Interfaces: Clock with nowMillis(), and LeaseManager with acquire, renew and release. Sketch: a map from name to the current lease, guarded by one lock. acquire succeeds when no lease exists or the existing one has expired, and then issues the next token from a counter that only increases. renew and release succeed only when the token equals the stored lease’s token and the lease has not expired.",
          "Invariant: at any time a name has at most one live lease and tokens for a name only increase. State transition test: A acquires at 0 with ttl 1000 and gets token 1. At 1000 B acquires and gets token 2. A then calls release with token 1, which must return false and leave B’s lease untouched. Add the boundary check that acquire at 999 returns null.",
        ],
        Senior: [
          "Keep release(name) as a shim and add release(lease). The shim looks up the token issued to the calling holder (the holder id the old acquire already took, or the calling thread) for that name and calls the token version, so it returns false when that holder has been replaced. Log every shim call, so the 40 call sites can be found and moved. Memory is small: 100,000 leases at about 100 bytes each is 10 MB. Expire lazily on acquire, plus a sweep every second that removes entries whose expiry has passed, so the map does not keep dead names forever.",
          "Hazards: wall-clock jumps must not extend or shorten leases, so inject a monotonic clock. Renewal racing expiry is the main race: a renew at exactly the expiry time must fail. Expiry callbacks run after the lock is released, so a callback that calls acquire cannot deadlock. At 2,000 acquires per second a single lock is held for microseconds, so contention is low.",
          "Failure interleaving test: A’s renew and B’s acquire both arrive at the expiry time, and a scheduler runs them in each order. In both orders exactly one of them holds the lease afterwards, and A never holds it together with B. Second test: the sweep reads an expired entry, B acquires it, and the sweep then removes it. B’s lease must survive, so the sweep removes only when the token still matches.",
        ],
      },
    },
    "reversible-commands": {
      opening: {
        Junior: "Design undo and redo for a text editor that supports inserting a string at a position and deleting a range. Keep at most 50 commands of history.",
        "Mid-level": "Design undo and redo for a text editor with grouped edits and redo invalidation after a new edit.",
        Senior: "Design undo and redo for a text editor with grouped edits and redo invalidation after a new edit. Documents reach 10 million characters, histories reach 100,000 commands, and two plugins register callbacks that run while an undo is in progress.",
      },
      answer: {
        Junior: [
          "Modelling choice: every edit is a command object that knows how to apply and reverse itself, and the editor keeps an undo list and a redo list. Signatures: insert(position: int, text: String), delete(start: int, end: int), undo(): boolean, redo(): boolean, text(): String. Invariant: undo followed by redo restores the same text, and a new edit empties the redo list. Trace: from empty text, insert(0, “ab”), then insert(2, “c”) gives “abc”. undo gives “ab” and redo gives “abc”.",
          "Invalid input: insert(5, “x”) on a text of length 3 throws IndexOutOfBounds and leaves both lists unchanged, so a failed edit is never recorded. undo with an empty history returns false. Test also that after undo, a new insert makes redo return false.",
        ],
        "Mid-level": [
          "Interfaces: Command with apply(doc) and revert(doc), implemented by InsertCommand, DeleteCommand and CompositeCommand. DeleteCommand captures the removed text when it first runs, so revert can put it back. A composite applies its children in order and reverts them in reverse order. Sketch: execute(command) applies it, pushes it on the undo list, and clears the redo list. undo pops, reverts, and pushes onto redo.",
          "Invariant: the text always equals the result of applying the undo list in order to the empty document. State transition test for atomic groups: a composite of insert then delete where the delete fails must leave the text as it was before the composite and record nothing. Second test: with text “ab”, undo the last edit, insert “z”, and assert redo returns false.",
        ],
        Senior: [
          "Keep undo() and redo() unchanged, and add beginGroup() and endGroup(). Callers that never group see the same behavior, because every edit is its own group. A delete stores the removed text, so a delete of the whole 10-million-character document keeps 20 MB at two bytes per character. Cap history by bytes, for example 64 MB, dropping the oldest commands, and store insert commands by range and text to keep 100,000 small commands, at about 50 bytes each, near 5 MB.",
          "Reentrancy hazard: a plugin callback that edits the document during undo would add a command in the middle of a reversal and corrupt the lists. Reject edits made from a callback with a state error, or queue them until the undo finishes. Concurrency: all edits run on one editor thread, and other threads post tasks to it. Undo of a composite must be all or nothing, so if a child revert fails, reapply the children already reverted.",
          "Failure interleaving test: a callback registered for undo tries to insert text while command 3 is being reversed. Assert the document equals a plain undo, command 3 is on the redo list, and the callback receives the state error. Second test: the third child of a four-child composite throws on revert, and the text returns to its pre-undo value with the undo list intact.",
        ],
      },
    },
    "policy-evaluation": {
      opening: {
        Junior: "Design a rule evaluator for access requests. Each rule answers allow, deny or abstain, and the caller wants a final answer plus the rule that decided it.",
        "Mid-level": "Design a rule evaluator with allow, deny, and abstain outcomes. Callers need explanations of the winning decision.",
        Senior: "Design a rule evaluator with allow, deny, and abstain outcomes. Callers need explanations of the winning decision. The policy set has 5,000 rules, 20,000 evaluations arrive per second, and rule authors want to add new outcome types without breaking existing callers.",
      },
      answer: {
        Junior: [
          "Modelling choice: rules are small objects that return an outcome, and the evaluator combines outcomes with one fixed precedence: any deny wins, otherwise any allow wins, otherwise the default is deny. Signatures: Rule.id(): String, Rule.evaluate(request): Outcome, and Evaluator.decide(request, rules: List<Rule>): Decision, where Decision has a final answer and a ruleId. Trace: r1 allows, r2 abstains and r3 denies, so the decision is DENY with ruleId r3.",
          "Invalid input: a null request throws IllegalArgument. An empty rule list, or a list where every rule abstains, returns DENY with ruleId null and the explanation “no rule matched”, because failing closed is safer than allowing. Test the trace, the empty list and a list with only abstentions.",
        ],
        "Mid-level": [
          "Define precedence precisely: deny beats allow, abstain is ignored, and ties between rules with the same outcome go to the one earlier in priority order, so the explanation is stable. Sketch: loop through rules in order, return at the first deny with its id, remember the first allow, and after the loop return the remembered allow or the default deny. The decision is a pure function of the request and the ordered rules.",
          "Invariant: the same request and rule order always give the same decision and the same winning rule. State transition test with conflicting rules: with [allow A, deny B] the result is DENY by B, and with [deny B, allow A] it is still DENY by B. A third test removes B and expects ALLOW by A. Also assert the explanation lists the rules that were consulted before the decision.",
        ],
        Senior: [
          "Keep decide returning only ALLOW or DENY for existing callers, and add decideDetailed, which can return new outcome types such as REQUIRE_APPROVAL. The old method maps any outcome it does not know to DENY, which fails closed. At 20,000 evaluations per second against 5,000 rules, scanning every rule costs 100 million checks per second. Index rules by resource and action so a request sees about 50 candidates, which is 1 million checks per second.",
          "Hazards: rule updates must not change a decision midway, so evaluation reads one immutable snapshot published through an atomic reference, and the decision records the snapshot version. A rule that throws must not produce an allow, so treat the exception as a deny with an explanation. A rule that calls the evaluator again gets a depth limit of 3, to stop endless recursion.",
          "Failure interleaving test: swap in snapshot 12 while a request is being evaluated against snapshot 11, and assert the decision comes wholly from one version and names it. Second test: a rule throws on its second call, and the result is DENY with the rule id and the error class, never ALLOW. Run old callers’ fixtures against both entry points.",
        ],
      },
    },
    "chunked-downloads": {
      opening: {
        Junior: "Model the download of one file split into at most 10 chunks. It can be started, paused, resumed, cancelled and completed, and every chunk has a checksum.",
        "Mid-level": "Model a resumable download with cancellation, checksums, and storage that may run out of space.",
        Senior: "Model a resumable download with cancellation, checksums, and storage that may run out of space. Files reach 50 GB in 8 MB chunks, 200 downloads run at once, and existing callers poll a status string.",
      },
      answer: {
        Junior: [
          "Modelling choice: one Download object with an explicit state and a set of verified chunk numbers. Signatures: Download(url: String, totalChunks: int), start(), pause(), resume(), cancel(), onChunk(index: int, data: bytes, checksum: String), state(): State, with states PENDING, RUNNING, PAUSED, COMPLETED, CANCELLED and FAILED. Invariant: COMPLETED is reached only when all chunks from 0 to totalChunks − 1 are verified, and terminal states never change. Trace with 2 chunks: start gives RUNNING, then two good onChunk calls give COMPLETED.",
          "Invalid input: onChunk(5, …) on a 2-chunk download throws IndexOutOfBounds. A chunk whose checksum does not match is rejected, stays missing, and the state stays RUNNING. Calling start twice is rejected. Test each of these and check the verified set after each failure.",
        ],
        "Mid-level": [
          "Separate the transfer state machine from storage. Interfaces: ChunkStore with write(index, data) that may throw DiskFull, and has(index). The Download holds a transition table, for example RUNNING to PAUSED, COMPLETED, CANCELLED or FAILED. A chunk is marked verified only after the checksum matches and the write succeeded, in that order. A DiskFull error moves the download to PAUSED with a reason, keeps the verified chunks, and lets resume ask again for the missing ones.",
          "Invariant: the verified set contains only chunks that are on disk and match their checksum. State transition test: the write of chunk 3 throws DiskFull, so chunk 3 is not in the verified set and the state is PAUSED. After space is freed, resume requests only chunk 3 and the rest are not downloaded again. Second test: cancel while RUNNING, then a late onChunk arrives and is ignored without writing.",
        ],
        Senior: [
          "A 50 GB file in 8 MB chunks has 51,200 / 8 = 6,400 chunks, so the verified set is a bitmap of 6,400 bits, 800 bytes, and 200 downloads need 160 KB. Persist the bitmap by writing a temporary file and renaming it, after each chunk is written, so a crash between the write and the bitmap update only costs one repeated chunk. Cap buffers globally, for example 64 buffers of 8 MB, which is 512 MB, instead of allowing every download its own.",
          "Keep status() returning the same strings for the old states and map new states to the nearest old one, for example a download paused for space reports “PAUSED”. Add state() for new callers. Hazards: cancel racing a chunk completion, so the worker checks the state under the lock before marking a chunk, and cancel wins. A progress callback must not call pause on the same download while the lock is held.",
          "Failure interleaving test: a worker has written chunk 7 and is about to mark it when cancel arrives. Assert the final state is CANCELLED, the partial file is deleted, and the chunk is not marked. Second test: the process stops after the write and before the bitmap rename. On restart chunk 7 is downloaded again, the checksum is verified, and the file completes with 6,400 verified chunks.",
        ],
      },
    },
    "fair-resource-pool": {
      opening: {
        Junior: "Design a connection pool that holds at most 3 connections. A caller checks one out, uses it and returns it, and may wait a limited time when all are in use.",
        "Mid-level": "Design a connection pool API supporting timeouts, checkout, and return. Clients may cancel while waiting.",
        Senior: "Design a connection pool API supporting timeouts, checkout, and return. Clients may cancel while waiting. The pool has 50 connections, 2,000 checkouts arrive per second, and some existing callers never return a connection when their code throws.",
      },
      answer: {
        Junior: [
          "Modelling choice: the pool owns the connections and counts how many exist, and callers borrow them. Signatures: Pool(maxSize: int), checkout(timeoutMillis: long): Connection, which throws TimeoutError, and checkin(conn: Connection): void. Invariant: idle plus in-use connections never exceed maxSize. Trace with maxSize 1: checkout returns c1, a second checkout with 100 ms waits and then throws TimeoutError. After checkin(c1), checkout returns c1 again.",
          "Invalid input: a negative timeout throws IllegalArgument, checkin of a connection that did not come from this pool throws IllegalState, and checking in the same connection twice also throws, so the idle list never holds a duplicate. Test each of these and verify that the counts are unchanged afterwards.",
        ],
        "Mid-level": [
          "Interfaces: Pool.acquire(timeout, cancel: CancelToken) returns a Lease, and Lease.close() returns the connection. Waiters are kept in a first-in, first-out queue so the longest waiter is served first. Each waiter has a state that moves from WAITING to GRANTED or from WAITING to CANCELLED by one atomic compare-and-set, so a handoff and a cancel cannot both win. If cancel loses because the connection was already granted, the cancel handler closes the lease and returns the connection.",
          "Invariant: every connection is idle, held by exactly one lease, or being closed, and a waiter ends with exactly one connection or none. State transition test: one connection is in use and waiter W is queued. Fire cancel(W) and checkin at the same moment in both orders. Afterwards the pool must have one idle connection or W must hold it with a live lease, and the in-use count must match. Shutdown rejects new acquires and wakes all waiters with PoolClosed.",
        ],
        Senior: [
          "Keep checkout and checkin for existing callers, and add acquire with try-with-resources style leases for new ones. Add a hold deadline, for example 30 seconds, for old-style checkouts. A watchdog reclaims a connection past the deadline, logs the stack captured at checkout, closes it rather than reusing it, because the leaker may still be using it, and frees the capacity slot. Sizing check: 2,000 per second at 20 ms each needs 40 connections, which is 80 percent of 50, and 3,000 per second needs 60, so the queue grows and waits must time out.",
          "Bound the wait queue, for example 200 waiters, and reject beyond it with a fast failure, so a spike does not become a delay for everyone. Hazards: reclaim and a late checkin racing, so each lease has a generation number and a late checkin with an old generation is ignored. A callback that runs on grant must not call acquire while the pool lock is held.",
          "Failure interleaving test: the watchdog reclaims connection c at the same moment the caller returns it. In both orders the pool ends with the capacity slot freed exactly once, and counts stay between 0 and 50. Second test: 60 callers each ask for a connection with a 100 ms timeout and keep it for the whole test. Exactly 50 get connections, 10 time out or are rejected, and none leak.",
        ],
      },
    },
    "composable-discounts": {
      opening: {
        Junior: "Model discounts for one cart worth a known subtotal in cents. A discount is a percentage or a fixed number of cents off, and some pairs cannot be used together.",
        "Mid-level": "Model discounts that can stack, exclude each other, or have a maximum value. Explain how you select a valid combination.",
        Senior: "Model discounts that can stack, exclude each other, or have a maximum value. Explain how you select a valid combination. A cart can have 30 eligible discounts, existing checkout code calls applyBest(cart) and expects one total, and totals for past orders must not change.",
      },
      answer: {
        Junior: [
          "Modelling choice: a Discount value with an id, a kind of PERCENT or FIXED, and an amount, applied in the order given. Signatures: DiscountEngine.apply(subtotalCents: long, discounts: List<Discount>): long and Discount.conflictsWith(other): boolean. Rules: a percentage discount is taken from the current amount and rounded down to whole cents, and the total never goes below 0. Trace: subtotal 10,000 cents with 10 percent off and then 500 cents off gives 10,000 − 1,000 = 9,000, then 8,500.",
          "Invalid input: a percentage above 100, a negative amount and a null entry are rejected with IllegalArgument. Two discounts that conflict return a ConflictError that names both ids, and nothing is applied. Test the trace, a fixed discount larger than the subtotal, which must give 0, and one conflicting pair.",
        ],
        "Mid-level": [
          "Give every discount a priority, an exclusion group and an optional maxCents cap. Selection: sort by priority and then by id, take each discount unless its group is already used, and apply it with the amount limited to maxCents. Order is part of the contract because it changes the result: on 1,000 cents, 10 percent first and then 100 off gives 900 − 100 = 800, while 100 off first and then 10 percent gives 900 − 90 = 810.",
          "Invariant: the same inputs give the same total in any input order, no two selected discounts share a group, and the total is at least 0. State transition test: put SPRING and VIP in one group, with SPRING at higher priority. Whichever order they are passed in, SPRING is applied and VIP is reported as skipped. Rounding test: 5 percent of 999 cents is 49.95, so 49 cents is taken and the result is 950.",
        ],
        Senior: [
          "Thirty eligible discounts mean 2^30 = 1,073,741,824 possible subsets, so searching every combination is not possible. Select greedily by priority with exclusion groups, which costs O(n log n) for 30 items, and pin the rule in a named policy version. Keep applyBest(cart): long and make it call a new price(cart, policy) that also returns which discounts applied and which were rejected with reasons. Old orders keep their stored totals, and the rounding mode is fixed in the policy version.",
          "Hazards: a discount with a redemption limit, for example 1,000 uses in total, must be reserved atomically at checkout, otherwise two carts can both take the last redemption. A discount that expires between pricing and checkout must trigger a reprice instead of a silent change. Rule callbacks must not mutate the cart while it is being priced, so price() works on a copy.",
          "Failure interleaving test: 1,001 carts race for 1,000 redemptions. Exactly 1,000 succeed, one is repriced without the discount, and the counter ends at 1,000. Second test: the discount’s end time falls between price() and checkout, and checkout returns a repriced total with a clear reason. Third, run the old applyBest fixtures against the new path with the same totals.",
        ],
      },
    },
    "immutable-revisions": {
      opening: {
        Junior: "Design a document store where every save creates a new revision and old revisions can still be read. Two editors may save the same document.",
        "Mid-level": "Design a document revision API supporting historical reads and optimistic writes from two editors.",
        Senior: "Design a document revision API supporting historical reads and optimistic writes from two editors. A document can reach 100,000 revisions of 20 KB, 500 saves arrive per second across all documents, and existing callers use save(doc) with no version.",
      },
      answer: {
        Junior: [
          "Modelling choice: revisions are append-only and numbered, and a save states which revision it was based on. Signatures: create(id: String, text: String): Revision, save(id: String, text: String, baseRevision: int): Revision, read(id: String, revision: int): String, and latest(id: String): Revision. Invariant: a stored revision is never changed. Trace: create(“d”, “hello”) gives revision 1. save(“d”, “hello!”, 1) gives revision 2. read(“d”, 1) still returns “hello”.",
          "Invalid input: save(“d”, “x”, 1) when the latest revision is 2 throws ConflictError and returns the latest revision number, so the editor can merge. read of a revision that does not exist throws NotFound. Test the trace, the conflict, and that the failed save left exactly 2 revisions.",
        ],
        "Mid-level": [
          "Interface: RevisionStore.append(id, expectedLatest, content) returns Ok(revision) or Conflict(latest). The store compares expectedLatest with the real latest and appends only when they match, as one atomic step, which is optimistic concurrency. Revision numbers increase by exactly 1, and read returns the content stored at that number. A conflict returns data, not an exception, so callers branch on it.",
          "Invariant: revision n exists exactly when the latest is at least n, content never changes, and numbers have no gaps. State transition test: editors A and B both read revision 1. A saves and gets 2. B saves with base 1 and gets Conflict(2), and the store still has 2 revisions with A’s content as revision 2. B retries with base 2 and gets revision 3. Check that revision 1 reads unchanged at every step.",
        ],
        Senior: [
          "Keep save(doc) as a shim and mark it deprecated. It reads the latest revision and appends with that base, retrying up to 3 times on Conflict, then fails. Record each shim write with a flag, because it can silently overwrite a concurrent edit and callers should move to the versioned call. Storage: 100,000 full copies of 20 KB is 2 GB for one document. Store a full snapshot every 100 revisions, 1,000 snapshots at 20 KB is 20 MB, plus 99,000 deltas of about 500 bytes, 49.5 MB, so a read applies at most 99 deltas.",
          "At 500 saves per second across many documents, contention on one document is low, so a conditional write in the database is enough and no global lock is needed. Hazard: a crash after the content is written but before the latest pointer moves. Derive the revision’s storage key from the document and the number, so a retry rewrites the same bytes and the orphan is invisible. A listener on save must not call save on the same document.",
          "Failure interleaving test: two threads save with the same base while a scheduler pauses both just before the comparison. Exactly one gets Ok, the other gets Conflict, and the store has one new revision. Second test: stop the process between writing content and moving the pointer, restart, retry the same save, and assert one new revision and no gap in the numbers.",
        ],
      },
    },
    "streaming-parser": {
      opening: {
        Junior: "Design a parser that reads newline-delimited records from chunks of text. A record is one line of at most 100 characters, and a chunk can end in the middle of a line.",
        "Mid-level": "Design an incremental parser for newline-delimited records. Records can span chunks and malformed input must be reported.",
        Senior: "Design an incremental parser for newline-delimited records. Records can span chunks and malformed input must be reported. Chunks are 64 KB, input reaches 10 GB, records may be up to 1 MB, and existing callers pass a whole string to parse(text).",
      },
      answer: {
        Junior: [
          "Modelling choice: a parser object that keeps only the unfinished end of the last chunk. Signatures: Parser(maxRecordLength: int), feed(chunk: String): List<String>, and finish(): List<String>. Invariant: the buffer holds only text after the last newline. Trace: feed(“ab\\ncd”) returns [“ab”] and keeps “cd”. feed(“e\\n”) returns [“cde”]. finish() returns [] because the buffer is empty.",
          "Invalid input: a line longer than maxRecordLength throws RecordTooLong with its starting offset, so a missing newline cannot grow memory without limit. If the input ends in “xy” with no newline, finish() returns [“xy”] as the last record. Test the trace, the over-long line and the unterminated last line.",
        ],
        "Mid-level": [
          "Interfaces: RecordSink with onRecord(text) and onError(code, offset), and Parser.feed(chunk) that pushes into the sink. The parser also treats a carriage return before a newline as part of the line ending. Sketch: scan the chunk for newlines, emit each complete line together with any buffered prefix, and keep the remainder. An over-long line moves the parser to a DISCARDING state, reports one error, and skips text until the next newline.",
          "Invariant: buffered characters never exceed maxRecordLength, and each bad line reports exactly one error. State transition test with maxRecordLength 5: feed(“xxxxxxxx”) reports one error. A later feed(“yy\\nok\\n”) reports no second error, delivers only “ok”, and returns the parser to normal. Boundary test: feed(“a\\r”) then feed(“\\nb\\n”) yields “a” and “b”, with no stray carriage return.",
        ],
        Senior: [
          "Keep parse(text) as a wrapper that creates a parser, feeds the whole string, calls finish, and collects the records, throwing on the first error as it does today. New code uses the sink. Scale: 10 GB in 64 KB chunks is 10,485,760 KB / 64 = 163,840 chunks, and memory stays near one chunk plus at most a 1 MB buffer, so about 1.1 MB regardless of input size. Process bytes, or keep decoder state, because a multi-byte UTF-8 character can be split between chunks.",
          "Hazards: a sink callback that calls feed on the same parser would reorder records, so reject it with IllegalState. A sink that is slow must not make the parser buffer more, so feed returns only after the sink has handled each record. A parser shared between threads is not supported and is documented as single-owner, with a check that fails fast.",
          "Failure interleaving test: take a fixed input with multi-byte characters and carriage returns, and split it at every position from 0 to its length, feeding two chunks. The output must equal the single-chunk output for every split. Second test: a 1.5 MB line against a 1 MB limit reports one error at the right offset, memory stays below 1.2 MB, and the next record is parsed correctly.",
        ],
      },
    },
    "configurable-pizza-order": {
      opening: {
        Junior: "Model pizzas with one of three sizes, one crust and up to four toppings, where topping prices depend on the size. Quote an order of at most five pizzas in whole cents.",
        "Mid-level": "Model pizzas by size, crust, and toppings, with topping prices that vary by size. Support quantities and quote an order in integer cents. A menu update must leave an already confirmed order total intact.",
        Senior: "Model pizzas by size, crust, and toppings, with topping prices that vary by size. Support quantities and quote an order in integer cents. A menu update must leave an already confirmed order total intact. The menu has 3 sizes, 4 crusts and 20 toppings, changes twice a day, and quotes stay valid for 10 minutes at 200 orders per second.",
      },
      answer: {
        Junior: [
          "Modelling choice: a pizza is an immutable value made of size, crust and a set of toppings, and a menu prices it by rule. Signatures: Pizza(size: Size, crust: Crust, toppings: Set<Topping>), Menu.unitPriceCents(pizza: Pizza): long, Order.addLine(pizza: Pizza, quantity: int): void, and Order.quoteCents(): long. Invariant: the unit price is the size’s base price plus the crust surcharge plus the price of each topping at that size. Trace: a small thin-crust pizza with olives, where small costs 900, thin costs 0 and olives cost 100 on small, has unit price 1,000, so quantity 2 gives 2,000.",
          "Invalid input: a fifth topping throws IllegalArgument, a quantity of 0 is rejected, and a topping that the menu does not list for that size is rejected. Using a set for toppings makes duplicates impossible by construction. Test the trace on a medium size too, where a base of 1,100 and olives at 150 give a unit price of 1,250, and check that it differs from small.",
        ],
        "Mid-level": [
          "Modelling choice: a Pizza configuration is immutable and validated against a versioned Menu, and an order line snapshots the menu version, the configuration, the quantity and the unit price at confirmation. Interfaces: Menu.version(), Menu.validate(pizza), Menu.unitPriceCents(pizza), and OrderLine as a record. The price is computed from base, surcharge and topping tables, not looked up per combination.",
          "Invariant: a confirmed order’s total equals the sum of quantity times stored unit price for its lines, and it does not read the menu again. State transition test: confirm at menu version 7 with olives at 100 on a small pizza and quantity 2, so the total is 2,000 with a 900 base. Publish version 8 with olives at 120. The confirmed total stays 2,000, and a new quote on version 8 gives unit price 1,020. Also test that confirming with an unsupported crust fails and leaves the order a draft.",
        ],
        Senior: [
          "The configuration space is 3 × 4 × 2^20 = 12,582,912 combinations, so price by formula and never by an enumerated table. Keep Menu.price(pizza) for existing callers, defaulting to the latest version. Make quotes stateless: a quote contains the menu version and the lines and carries a signature, so 200 orders per second over a 10-minute validity window do not need 120,000 stored quotes. Retain at least the last 2 menu versions plus every version still in a valid quote.",
          "Hazards: publish a new menu through one atomic pointer swap, so a request never sees half of a menu. Confirm must price with the quote’s version, not the latest, otherwise the customer pays something they were not shown. Two confirms of one quote must create one order, using the quote’s id as an idempotency key. A menu publish listener must not call quote while the swap is in progress.",
          "Failure interleaving test: quote at version 7, publish version 8, confirm at minute 9. Assert the order uses the version 7 price. Confirm at minute 10 and 1 second must fail with QuoteExpired and require a new quote. Second test: two threads confirm the same signed quote, paused after the signature check, and exactly one order exists afterwards.",
        ],
      },
    },
    "expiring-lru-contract": {
      opening: {
        Junior: "Specify get, put and remove for an LRU cache that holds at most 3 entries, each with a lifetime in seconds. An item past its lifetime counts as missing.",
        "Mid-level": "Specify get, put and remove for a capacity-limited LRU cache with per-entry TTL. An expired item is a miss and must never be refreshed by reading it. Describe how insertion handles expired entries before evicting live items.",
        Senior: "Specify get, put and remove for a capacity-limited LRU cache with per-entry TTL. An expired item is a miss and must never be refreshed by reading it. Describe how insertion handles expired entries before evicting live items. The cache holds 10 million entries with TTLs from 1 second to 1 hour, 1 million operations per second arrive from 32 threads, and existing callers use put(key, value) with no TTL.",
      },
      answer: {
        Junior: [
          "Modelling choice: recency and expiry are separate facts about an entry, and time comes from an injected clock. Signatures: ExpiringLru(capacity: int, clock: Clock), get(key: String): String or null, put(key: String, value: String, ttlSeconds: long): void, and remove(key: String): boolean. Invariant: the cache holds at most capacity live entries and never returns an expired one. Trace with capacity 2: at time 0, put a with ttl 10. At time 5, get a returns its value, and a becomes most recent but still expires at 10. At time 10, get a returns null.",
          "Invalid input: a ttl of 0 or less throws IllegalArgument, and capacity below 1 is rejected. An entry is expired when now is at least its insertion time plus its ttl, so the exact boundary is a miss. remove returns false for a missing or already expired key. Test the trace at times 9 and 10 to pin the boundary.",
        ],
        "Mid-level": [
          "Sketch: a map from key to node plus a doubly linked list ordered by recency, each node storing its expiry time. get removes an expired node and returns null, and otherwise moves a live node to the front without changing its expiry. put replaces value and expiry and moves the node to the front. When the cache is full, put first removes expired entries, and only then evicts the least recently used live entry.",
          "Invariant: the map and list hold the same keys, and no get ever extends an expiry. State transition test with capacity 2: at time 0 put a with ttl 5 and b with ttl 100. At time 1 get a, so a is the most recent and b is the tail. At time 6 put c. Because a has expired, a is dropped and the live entry b must remain. A naive tail eviction would wrongly remove b.",
        ],
        Senior: [
          "Scanning for expired entries on every full put is O(n), which is far too slow for 10 million entries. Use an expiration index: a timing wheel with 3,600 one-second slots covers TTLs up to an hour, and a sweeper drains one slot per second. Each wheel entry carries a generation number that put increments on replacement, so a stale wheel entry is ignored. Per entry overhead of about 40 bytes for links, map slot and expiry is about 400 MB at 10 million entries before keys and values.",
          "Existing put(key, value) keeps its meaning by calling the new method with no expiry, so old callers see no new expirations. At 1 million operations per second from 32 threads one lock is too hot, so split into 64 segments, each with its own map, list and lock, and capacity 10,000,000 / 64 = 156,250 per segment. That makes the global LRU approximate, which should be documented. Eviction listeners run after the segment lock is released.",
          "Failure interleaving test: the sweeper has read key k’s wheel entry with generation 1, and then put replaces k with a longer TTL as generation 2. When the sweeper resumes, it must see the generation mismatch and leave k in place. Second test: a get and the sweeper race on an entry at the exact expiry time, and in both orders the caller sees a miss and the entry is removed once.",
        ],
      },
    },
  },
  oral: {
    "oral-reservation-states": {
      opening: {
        Junior: "A ticket hold keeps one seat for a few minutes while a buyer pays. Which operations should a hold offer, and which states can it be in?",
        "Mid-level": "What operations should a ticket hold expose?",
        Senior: "What operations should a ticket hold expose when 50,000 holds are created per minute, each lasts five minutes, and payment can arrive at any moment?",
      },
      answer: {
        Junior: [
          "Modelling choice: a hold is a small state machine with the states HELD, CONFIRMED, EXPIRED and RELEASED. Operations: hold(seat, ttlSeconds), confirm(holdId), release(holdId), and an expiry that a timer triggers. Invariant: only a HELD hold can change, and the other three states are final. Example: hold seat 12A at time 0 for 300 seconds, confirm at 100 and the hold is CONFIRMED. A confirm at 400 on a different hold that has expired is rejected.",
          "Each operation checks the current state first and returns a result that says why it was refused. Keep the state private to the hold, so no caller can set it directly. Limit of this model: one seat has at most one live hold, so hold on a seat that is HELD or CONFIRMED must fail.",
        ],
        "Mid-level": [
          "Modelling choice: keep all transitions in one class with an explicit table of allowed moves, HELD to CONFIRMED, EXPIRED or RELEASED, and nothing out of those. Operations return a result type, either Ok or a reason such as Expired or AlreadyConfirmed, and not a boolean. Invariant: a seat has at most one hold in HELD or CONFIRMED at a time.",
          "A tempting alternative is a separate boolean such as isExpired next to the state. It allows a hold that is both CONFIRMED and expired, which no rule forbids and no query can interpret. Derive expiry from the expiry time and the clock at the moment of the transition. Each operation is O(1), and tests walk every cell of the transition table.",
        ],
        Senior: [
          "Numbers: 50,000 holds per minute is about 833 per second, and with a five-minute life about 250,000 holds are live at once, which is 25 MB at 100 bytes each. A timer wheel expires them without scanning, and the seat index guarantees one live hold per seat. Operations stay the same: hold, confirm, release and expire, each a conditional update on state and expiry time.",
          "Invariant: HELD to CONFIRMED happens only while now is before the expiry time, and only once. A payment that arrives after expiry must not confirm the hold. It goes to a refund or reconciliation path. Expect a small share of late payments, and watch the late-confirm rate, because it is the signal that the five-minute window is too short.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: seat 12A is held at time 0 and expires at 300. A confirm at 299 moves the hold to CONFIRMED, and the timer at 300 sees CONFIRMED and does nothing. A confirm at 301 after the timer finds EXPIRED and is rejected. At exactly 300 the rule is that now at or after the expiry means expired, so the confirm is rejected.",
        ],
        "Mid-level": [
          "Two plausible answers are to lock the hold for both operations, or to use one conditional update on state and expiry. A lock is simple, but it tempts people to hold it across the payment call. I choose the conditional update: set CONFIRMED where state is HELD and the expiry is after now, and check that one row changed. The expiry timer uses the same shape with EXPIRED, so exactly one of them wins.",
        ],
        Senior: [
          "The assumption that matters most is that late payments are rare. At 833 holds per second, if more than 0.5 percent of confirms arrive after expiry, that is about 4 per second and a visible refund load. That evidence would change my decision: I would lengthen the hold, add a short grace window that keeps the seat unsold, or authorize payment before the hold starts counting down.",
        ],
      },
    },
    "oral-pricing-rules": {
      opening: {
        Junior: "A shop has a few pricing rules, such as a bulk price and a member price. How would you let a caller combine them to price one item?",
        "Mid-level": "How would you let clients combine pricing rules?",
        Senior: "How would you let clients combine pricing rules when 300 rules exist, 40 teams add rules, and every price must be reproducible for audits months later?",
      },
      answer: {
        Junior: [
          "Modelling choice: each rule is an object with one method, apply(price, context): price, and a pricing function applies a list of rules in a fixed order. Invariant: the same list in the same order always gives the same price, and the price never goes below 0. Example: a bulk rule takes 10 percent off and a member rule takes 200 cents off. On 3,000 cents the result is 2,700, then 2,500.",
          "Keep rules free of hidden state so the caller can see what was applied. Return the final price together with the names of the rules that changed it. Limit: the order matters, so the list order is part of the interface and must be documented.",
        ],
        "Mid-level": [
          "Modelling choice: a Rule interface with apply and an explicit priority, and a RuleSet that sorts by priority and then by id so the order does not depend on registration order. Each rule returns a new price and a record of what it did. Invariant: the rule set is deterministic and idempotent for the same input, and prices are in integer cents.",
          "Compare two designs. A chain of decorators wraps one rule in another, which hides the order inside the nesting. A flat sorted list makes the order visible and testable. I choose the list. A test applies the same two rules in both orders and asserts that the contract’s order wins: 10 percent then 200 off on 3,000 gives 2,500, while 200 off then 10 percent gives 2,520.",
        ],
        Senior: [
          "At 300 rules, group rules into stages such as base, volume, promotion and tax, with a fixed order of stages and priority only inside a stage. That limits the surprise a team can cause and lets each stage have its own tests. Every priced result stores the rule set version and the ids and outputs of the applied rules, so a price from six months ago can be recomputed or explained.",
          "Invariant: a published rule set version is immutable, and a rule change creates a new version. With 40 teams adding rules, require each rule to declare the stage and fields it reads, and run a compatibility test that prices a fixed sample of 1,000 historical carts before a version is published. A difference outside the changed rule’s scope blocks the release.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: a spring rule and a member rule cannot both apply to one item. Give each rule an exclusion group name, and when the second rule in the same group is reached, skip it and record the skip. With the spring rule first, the item gets only the spring discount, and the result lists the member rule as skipped because of the group.",
        ],
        "Mid-level": [
          "Two plausible answers are a pairwise conflict table, or an exclusion group on each rule. A table lists every forbidden pair, which grows with the square of the number of rules, and 300 rules could need up to 44,850 pairs. A group name is one field per rule. I choose groups, with a table only for the rare cross-group exception.",
        ],
        Senior: [
          "The assumption that matters most is that conflicts are mostly within a small number of groups. If rules conflict across many groups, group names stop being enough and the priority order alone hides the cost. The evidence that would change my decision is the share of priced carts where a skipped rule would have been cheaper for the customer: if it exceeds 1 percent, I would add an explicit best-combination search for small rule counts.",
        ],
      },
    },
    "oral-notification-fan-out": {
      opening: {
        Junior: "An app sends a message to everyone who subscribed to a topic. Which interface would separate sending a message from remembering who subscribed?",
        "Mid-level": "Which interface separates delivery from subscription tracking?",
        Senior: "Which interface separates delivery from subscription tracking when a topic has 200,000 subscribers, messages go out 50 times per minute, and a subscriber list changes while a message is being delivered?",
      },
      answer: {
        Junior: [
          "Modelling choice: two small interfaces. A SubscriptionStore has add(topic, subscriber), remove(topic, subscriber) and subscribers(topic), and a Sender has deliver(subscriber, message). A Publisher uses both and knows nothing about how either is stored or sent. Invariant: a subscriber appears at most once per topic. Example: subscribe alice and bob to news, then publish “hi” and the sender is called once for each of them.",
          "Keep subscription rules in the store and delivery details in the sender, so each can be tested alone. A fake sender that records calls tests the publisher. A limit of this shape is that a delivery failure for one subscriber should not stop the others, so the publisher collects failures and reports them together.",
        ],
        "Mid-level": [
          "Modelling choice: the publisher takes a snapshot of the subscriber list at the start and iterates over the snapshot, so a change during delivery cannot corrupt the loop. Interfaces: SubscriptionStore with snapshot(topic): List, and Sender.deliver(subscriber, message): Result. Invariant: a message goes to each subscriber in the snapshot at most once, and a failure for one does not stop the rest.",
          "Compare two designs for the snapshot. Copying the list costs O(n) time and memory for every publish, while a persistent list with versions shares structure and copies nothing. For small lists I choose the plain copy because it is easy to reason about. A test removes a subscriber from inside the sender for the first subscriber and asserts that the loop finishes and no exception escapes.",
        ],
        Senior: [
          "Numbers: 200,000 subscribers at 50 messages per minute is about 167,000 deliveries per second, so delivery cannot be one loop on one thread. Page the snapshot in batches of 1,000, which gives 200 batches per message, and send each batch as a separate task. The invariant is per batch: each subscriber appears once in exactly one batch, so a retry of one batch cannot duplicate other batches.",
          "Hazards: subscribers added after the snapshot do not get the message, which should be documented as the contract. A remove during delivery should still allow a message that was already in flight. A delivery callback that subscribes or unsubscribes must not run inside the store’s lock. Record the snapshot version in the message so late deliveries can be explained.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: three subscribers a, b and c, and b unsubscribes while the message is going to a. With a snapshot of a, b and c, b still receives this one message, because it was subscribed when the publish started. The next publish takes a new snapshot with a and c only. The tests assert both results.",
        ],
        "Mid-level": [
          "Two plausible answers are that an unsubscribe takes effect immediately for in-flight messages, or only for later messages. Immediate removal is closer to what the user asked for, but it requires checking the store for every delivery. I choose later messages only, with a snapshot, because it is deterministic and cheap, and I document it. If a legal need requires an immediate stop, add a check against a revoked set just before each send.",
        ],
        Senior: [
          "The assumption that matters most is that sending one more message after an unsubscribe is harmless. The evidence that would change my decision is complaints or a compliance rule: if even 1 message in 10,000 sent after unsubscribe is a problem, I would add a revoked-subscriber check immediately before each delivery and accept the extra lookup per send.",
        ],
      },
    },
    "oral-undo-history": {
      opening: {
        Junior: "A text editor needs undo. What does a command that can be undone have to remember about the change it made?",
        "Mid-level": "What must an undoable command record?",
        Senior: "What must an undoable command record when documents reach 10 million characters, history holds 100,000 commands, and memory for history is capped at 64 MB?",
      },
      answer: {
        Junior: [
          "Modelling choice: a command has two operations, apply and revert, and stores whatever revert needs. An insert stores the position and the text. A delete stores the start position and the text that was removed, because that text is gone from the document. Invariant: apply followed by revert returns the document to exactly its earlier state. Example: delete(2, 4) on “abcdef” stores “cd”, and revert puts “cd” back at 2.",
          "Record only what is needed, not a copy of the whole document. Limit: a command that records positions is correct only if the commands before it are undone first, so history must be undone in reverse order.",
        ],
        "Mid-level": [
          "Modelling choice: the command stores the minimal data that makes revert exact, and the editor undoes commands strictly last in, first out. Insert records position and text, delete records position and removed text, and a replace records position, old text and new text. Invariant: the document equals the result of applying the undo list in order to the empty document.",
          "A tempting alternative is storing a full copy of the document for each command. It is simple but costs O(n) per edit, so 1,000 edits to a 10,000-character text store 10 million characters. Storing the change costs only the size of the change. A test applies ten mixed commands, reverts them all and checks the text equals the original, then reapplies and checks the final text.",
        ],
        Senior: [
          "Memory: a full copy per command at 10 million characters is 20 MB at two bytes per character, so 3 commands fill most of a 64 MB cap. Storing changes keeps 100,000 small commands near 5 MB at about 50 bytes each. A large delete still stores its removed text, up to 20 MB, so history is capped by bytes and the oldest commands are dropped first, and a command bigger than the cap is stored as not undoable with a warning.",
          "Invariant: dropping the oldest commands never leaves a revert that depends on a dropped one, because history is strictly last in, first out. Hazard: a callback during undo that edits the document would insert a command in the middle of a reversal, so it is rejected. Record a version number with each command, so a mismatch between a command and the document is detected instead of corrupting text.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the text is “ab”. Insert “c” gives “abc”, then undo returns “ab”, and the redo list holds the insert. Now insert “z”. The new text is “abz”, and the old redo entry for “c” is discarded, because applying it at position 2 would produce “abcz”, a state the user never saw. After that, redo does nothing.",
        ],
        "Mid-level": [
          "Two plausible answers are to clear the redo list on a new edit, or to keep it as a branch in a history tree. Clearing is simple and matches what users of most editors expect. A tree keeps every state reachable but needs a way to show and choose branches. I choose clearing, because the requirement is linear undo. If users later ask to recover a discarded branch, I would add the tree as a separate feature.",
        ],
        Senior: [
          "The assumption that matters most is that users never need to return to a discarded redo state. The evidence that would change my decision is support reports or telemetry showing that undo after a new edit is common, for example more than 1 percent of sessions, or a request for versions across edits. In that case I would keep the redo branch as a tree, at the cost of more memory per command.",
        ],
      },
    },
    "oral-resource-ownership": {
      opening: {
        Junior: "A report builder is given an open database connection by its caller. Who should close that connection, the builder or the caller?",
        "Mid-level": "Who closes a resource borrowed by a component?",
        Senior: "Who closes a resource borrowed by a component when 30 components share a pool of 100 connections, constructors can fail halfway, and a leaked connection costs one of the 100 slots until restart?",
      },
      answer: {
        Junior: [
          "Modelling choice: whoever opens a resource closes it. The caller opened the connection, so the caller closes it, and the builder only uses it. The rule is written in the builder’s documentation and in its type, for example a parameter called borrowed. Invariant: each resource has exactly one owner, and the owner closes it once. Example: the caller opens the connection, calls builder.run(connection), and closes the connection afterwards.",
          "A component that opens its own resource closes it in its own close method. The limit of the rule is failure: the closing code must run even when the work throws, so the owner closes in a finally block or a try-with-resources scope.",
        ],
        "Mid-level": [
          "Modelling choice: ownership is explicit in the constructor. A component that borrows a resource never closes it, and a component that creates or receives ownership implements close and closes it exactly once. Invariant: close is idempotent, so a second call is safe, and a component never uses a resource after it has closed it. Sketch: a flag guards close, and a transfer is marked with a separate factory such as takeOwnership.",
          "Compare two designs. Reference counting lets the last user close the resource, but it makes lifetime hard to read. Single ownership is simple and visible in code. I choose single ownership and add a test with a fake resource that counts opens and closes: after a normal run and after a run that throws, the counts are equal.",
        ],
        Senior: [
          "Numbers: 30 components sharing 100 slots means each leaked connection is 1 percent of capacity, so 10 leaks stop 10 percent of the pool. Make the pool lease connections with a deadline and a captured stack, so a leak is found and reclaimed. Ownership rule: the pool owns the connection, the lease is borrowed by a component for one call, and the component never stores it past that call.",
          "Hazards: a constructor that acquires two resources and fails on the second must close the first, so construct inside a scope that unwinds in reverse order. close called from two threads must be safe. A resource captured by a callback can outlive its owner, so callbacks receive an id, not the resource. Monitor in-use connections and the age of the oldest lease, and alert if the oldest lease passes 30 seconds.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: a component opens a file and then fails to open a network socket in its constructor. The file must be closed before the constructor throws. The test makes the socket factory throw, then asserts the fake file’s close count is 1. A second call to close on the half-built object does nothing and reports no error, so the count stays 1.",
        ],
        "Mid-level": [
          "Two plausible tests are a counting fake resource, or a leak detector that checks the pool’s in-use count after each test. The fake is precise: it can fail the second open on purpose, then assert exactly one close for each open. The leak detector catches leaks anywhere, but does not say where. I choose the fake for the double-close case and add the detector as a global safety net in the whole suite.",
        ],
        Senior: [
          "The assumption that matters most is that every failure path is exercised by a test. The evidence that would change my decision is the pool’s leak metric in production: if the in-use count does not return to 0 after quiet periods, or leases older than 30 seconds appear even once a week, then some failure path is untested, and I would add a fault-injection test that fails each construction step in turn.",
        ],
      },
    },
    "oral-payment-retries": {
      opening: {
        Junior: "A payment call can succeed, fail, or time out with no answer. How should a payment interface describe that third case?",
        "Mid-level": "How should a payment interface represent an unknown result?",
        Senior: "How should a payment interface represent an unknown result when 400 payments per second are made, about 0.1 percent of calls time out, and a duplicate charge costs far more than a delayed one?",
      },
      answer: {
        Junior: [
          "Modelling choice: the result has three cases, Succeeded, Failed and Unknown, instead of a boolean. Unknown means the call may or may not have charged the customer. Signature: charge(paymentId: String, amountCents: long): Result. Invariant: Unknown is never treated as Failed. Example: charge(“p1”, 500) times out, so the result is Unknown and the order stays in a pending state.",
          "Failed means the processor said it did not charge, so the caller may try again or give up. Unknown means the caller must find out before doing anything. The limit of two-case interfaces is that they force a timeout to be one or the other, and both choices are sometimes wrong.",
        ],
        "Mid-level": [
          "Modelling choice: a sealed result with Succeeded(receipt), Declined(reason), Failed(reason) for definite failures, and Unknown(paymentId) for no answer. The paymentId is chosen by the caller before the first attempt and is also the idempotency key. Invariant: one paymentId produces at most one charge. A lookup call status(paymentId) resolves an Unknown into one of the definite cases.",
          "Compare two handling choices for Unknown: retry immediately with the same key, or poll status first. Retrying with the same key is safe if the processor honors the key. Polling is safer when it does not. I choose to retry with the same key and fall back to status when the processor does not support keys. A test makes the first call time out after the fake processor records the charge, then asserts one charge after the retry.",
        ],
        Senior: [
          "Numbers: 400 payments per second with 0.1 percent timeouts is 0.4 Unknown results per second, about 1,440 per hour. Each is held in a PENDING state with its paymentId, and a reconciler polls status with exponential waits, 5 seconds, 30 seconds, then 5 minutes, until the processor answers. A duplicate charge is worse than a delay, so an Unknown is never converted to Failed without a definite answer or a daily reconciliation against the processor’s report.",
          "Invariant: a payment id reaches a terminal state once, and a late success after the caller gave up triggers a refund or an order, never silence. Hazard: two workers reconcile the same payment, so the transition from PENDING to a final state is a compare-and-set. Alert on the age of the oldest PENDING payment, and page when it exceeds 1 hour or when more than 50 are pending at once.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the call for payment p1 times out. The caller does not retry blindly. It looks up status(“p1”). If the processor says Succeeded, the order is paid. If it says NotFound, the caller sends the charge again with the same id “p1”, and the processor either charges once or returns the earlier result. The caller never creates a new id for the retry.",
        ],
        "Mid-level": [
          "Two plausible answers are to retry the charge with the same key, or to query the status first and retry only when it shows nothing. Retrying with the key is one round trip and is safe if the key is honored for at least 24 hours. Querying first costs an extra call but works with a processor that has weak key support. I choose a key retry, and use the status check when the processor has no key support.",
        ],
        Senior: [
          "The assumption that matters most is that the processor really deduplicates on the key for the whole retry window. The evidence that would change my decision is a test in the processor’s sandbox that sends the same key twice after a simulated timeout. If it ever creates two charges, or if the key expires within an hour while my reconciler waits longer, I would switch to status-first for every retry.",
        ],
      },
    },
    "oral-clock-boundaries": {
      opening: {
        Junior: "An in-memory cache lets entries expire after a number of seconds. Why should the cache receive a clock instead of reading the system time itself?",
        "Mid-level": "Why pass a clock to an expiring cache?",
        Senior: "Why pass a clock to an expiring cache that handles 1 million operations per second, runs on hosts whose system time is corrected by up to 2 seconds, and must be tested for expiry at exact boundaries?",
      },
      answer: {
        Junior: [
          "Modelling choice: the cache depends on a small Clock interface with one method, now(), and the real system clock is only one implementation. In tests a fake clock is moved by hand. Invariant: the cache never reads time except through the clock. Example: put a with ttl 10 at fake time 0, advance the clock to 9 and get returns the value, advance to 10 and get returns null, with no sleeping.",
          "Without a clock, expiry tests would sleep for real seconds and would still be flaky near the boundary. Limit: the fake clock only helps if all time reads go through it, so a stray system call in the cache body defeats the tests.",
        ],
        "Mid-level": [
          "Modelling choice: the Clock interface returns a monotonic reading, elapsed time since an arbitrary start, and not wall-clock time. An entry stores expiresAt as a reading plus the ttl. Invariant: an entry is live while now is less than expiresAt, and the same comparison is used everywhere. Wall time is for display only, because wall time can jump.",
          "Compare two designs for the boundary. Treating now equal to expiresAt as live is sometimes natural, but it makes an entry live for ttl plus one tick. Treating it as expired makes the lifetime exactly ttl. I choose expired at equality. The test sets ttl 10, checks live at 9, and checks a miss at 10, and a third check at 11 confirms it stays expired.",
        ],
        Senior: [
          "Numbers: at 1 million operations per second a clock read must be cheap, so use a monotonic nanosecond counter, not a formatted time, and read it once per operation. A system time correction of 2 seconds would extend or cut every ttl by 2 seconds if expiry used wall time, which for a 5-second ttl is a 40 percent error. A monotonic source is not affected by corrections.",
          "Invariant: expiry uses only differences of monotonic readings from the same source. Persisted or cross-host expiry cannot use a monotonic clock, because readings do not compare across restarts or hosts, so those use wall time with an explicit tolerance of at least 2 seconds. Boundary tests run at ttl minus 1, ttl, and ttl plus 1 tick, and a jump test moves the fake wall time back and forward while the cache result stays the same.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: an entry is put at wall time 100 seconds with ttl 10, so it should expire at 110. If the system clock is set back to 95 at time 105, a wall-clock cache sees 95, thinks 15 seconds remain, and keeps the entry for 15 more seconds. A cache using elapsed monotonic time still expires it five seconds later, as designed.",
        ],
        "Mid-level": [
          "Two plausible answers are to use a monotonic clock and ignore the jump, or to use wall time and detect backward jumps to clear the cache. The monotonic clock needs no detection and is correct for lifetimes inside one process. Clearing on a jump is a safe fallback only where wall time is required. I choose the monotonic clock for in-process expiry, and wall time only for stored or shared expiry.",
        ],
        Senior: [
          "The assumption that matters most is that the monotonic clock keeps advancing at the real rate while the process runs, including during suspend or virtual machine pauses. The evidence that would change my decision is a pause test on the real platform: if a host pause of 30 seconds does not move the monotonic reading, entries live longer than the ttl, and I would add a wall-time check as a second bound.",
        ],
      },
    },
    "oral-extensible-dispatch": {
      opening: {
        Junior: "A system routes each request to one of three servers. When is it worth turning the routing choice into a separate interface instead of an if statement?",
        "Mid-level": "When would you introduce a strategy interface for routing?",
        Senior: "When would you introduce a strategy interface for routing when 12 routing rules exist today, 4 teams add rules, and a routing decision runs 20,000 times per second?",
      },
      answer: {
        Junior: [
          "Modelling choice: introduce a strategy when the choice has more than one real implementation or is likely to change, and keep an if statement when it will not. The interface is small: Router.pick(request, servers): Server. Invariant: pick always returns one of the given servers, or fails with a clear error. Example: a round robin router and a least-loaded router both implement pick, and the caller does not change when one is swapped for the other.",
          "With only one rule and no sign of another, an if statement is clearer and cheaper to change. Limit: an interface adds a name, a file and a test for each strategy, so it needs a reason, such as two implementations that exist today.",
        ],
        "Mid-level": [
          "Modelling choice: add the interface when two conditions hold, there are at least two implementations that exist now and callers should not know which is used. Interface: Router.pick(request, healthyServers): Optional<Server>, returning empty when nothing is available. Invariant: a router never returns a server that was not in the list it received, and it has no side effects on the list.",
          "Compare keeping an if chain with a strategy. The chain is the smaller change at 3 rules, but each new rule edits the same function and conflicts across teams. The strategy lets a rule be added as a new class with its own tests. I choose the strategy at 12 rules. A test gives each router the same servers and asserts it only returns members, and a test with an empty list asserts an empty result.",
        ],
        Senior: [
          "At 20,000 decisions per second, the cost of an interface call is negligible compared with the work inside a rule, so the case for the interface is ownership, not speed. With 4 teams and 12 rules, a registry with a priority per router makes order explicit, and a fixed fallback router is always last. Rule changes ship as new versions with a shadow mode that logs the new decision beside the live one.",
          "Invariant: routers are pure functions of the request and a snapshot of server state, so a decision can be replayed. Before enabling a new strategy, compare it on at least 100,000 recorded requests and require agreement with the old one above an agreed level, or an explained difference. Keep the number of strategy kinds small, because each one multiplies the tests that callers and operators must understand.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the strategy picks server b, and b is down. The caller should not guess a server on its own. It reports the failure to the strategy’s fallback, and the fallback router picks a. If no server is healthy, the caller returns a clear service unavailable error to its own caller. Choosing between servers stays in the strategy, while failing the request stays in the caller.",
        ],
        "Mid-level": [
          "Two plausible answers are that the strategy retries internally, or that it returns one choice and the caller decides about failures. A strategy that retries hides time and load from the caller. I choose the caller owns the failure policy: timeouts, retry count and the final error. The strategy only answers who should be asked next, and it can be asked again with the failed server excluded.",
        ],
        Senior: [
          "The assumption that matters most is that a strategy can decide using only the request and the server snapshot. The evidence that would change my decision is a strategy that needs the result of the previous attempt, which would show that failure handling belongs partly inside it. If more than a few of the 12 rules need that history, I would widen the interface to pass an attempt record, not hide retries inside the rule.",
        ],
      },
    },
    "oral-versioned-interfaces": {
      opening: {
        Junior: "A library has an interface that many programs call. How can you change it without breaking those programs?",
        "Mid-level": "How can an interface evolve without breaking callers?",
        Senior: "How can an interface evolve without breaking callers when 150 programs call it, upgrades roll out over six weeks, and old and new versions run side by side?",
      },
      answer: {
        Junior: [
          "Modelling choice: add, do not change. A new method or a new optional parameter is safe, because old callers do not use it. Removing or renaming a method, changing a result type or tightening what is accepted breaks callers. Invariant: every call that worked before still works the same way. Example: add a method getUser(id, includeDeleted) and keep getUser(id) calling it with false.",
          "When a change cannot be additive, add a new method with a new name, mark the old one deprecated, and remove it only after nobody calls it. Limit: this keeps old code around for a while, which is the price of not breaking anyone.",
        ],
        "Mid-level": [
          "Modelling choice: treat the interface as a contract with a compatibility rule, additions allowed and removals or meaning changes not. Sketch: keep the old method as a thin wrapper over the new one, document defaults, and keep result fields that callers read. Invariant: behavior that the old contract documents is unchanged, including error types and ordering.",
          "Compare two paths for a breaking change: a new major version of the same interface, or a new method name beside the old one. A major version forces every caller to move at once. A new name lets callers move one at a time. I choose the new name. A test suite for the old contract runs against the new implementation on every build, so a regression shows up before release.",
        ],
        Senior: [
          "Numbers: 150 callers upgrading over six weeks means at some point both versions are live, so a rolling deploy needs compatibility in both directions: new servers accept old requests and old servers tolerate the new fields they ignore. Count the callers of each deprecated method from logs, and remove a method only when its count has been 0 for 30 days. Unknown fields in a request are ignored, not rejected.",
          "Invariant: a version of the interface works with the version before and the version after it. Publish a deprecation date and a replacement with each deprecation. Hazard: changing a default value is a breaking change even if the signature stays the same, so defaults are part of the contract. Add contract tests that record real caller requests and replay them against each new build, and block release on any difference.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: before the change, a consumer built against version 1 calls getUser(7) and reads name and email. The test keeps that consumer’s fixture, a request and the response fields it checks, and runs it against the new build. If the new build returns the same name and email and still accepts the call, the test passes. A rename of email to mail fails it at once.",
        ],
        "Mid-level": [
          "Two plausible answers are a recorded old consumer run against the new code, or a schema comparison tool that flags removed fields. The recorded consumer finds changes in behavior, such as ordering or default values, and the comparison tool finds only changes in shape. I choose the recorded consumer as the main check and add the schema comparison because it is cheap and runs in seconds.",
        ],
        Senior: [
          "The assumption that matters most is that the recorded requests cover how callers really use the interface. The evidence that would change my decision is a caller log showing a field or a call pattern that no fixture exercises. If more than about 1 percent of production calls match no recorded fixture, I would record more real traffic and treat the contract test as incomplete.",
        ],
      },
    },
    "oral-immutable-state": {
      opening: {
        Junior: "A date range object holds a start and an end. When should that kind of value object be immutable?",
        "Mid-level": "When should a value object be immutable?",
        Senior: "When should a value object be immutable if it is shared across 64 threads, kept as a key in maps with 10 million entries, and passed through code that other teams write?",
      },
      answer: {
        Junior: [
          "Modelling choice: make a value object immutable when it represents a value, not an identity. A date range from the 1st to the 5th is the same range anywhere it appears, so it should not change. Invariant: once created, its fields never change, and a range is valid at creation, so start is not after end. Example: range.withEnd(date) returns a new range and leaves the original alone.",
          "Immutable values can be shared freely and used as map keys. Limit: each change creates a new object, which costs a little memory, and that is almost always worth it.",
        ],
        "Mid-level": [
          "Modelling choice: immutable by default for anything with value semantics, meaning equality depends on its fields. Sketch: final fields set in the constructor, the constructor validates, and changes return new instances. Invariant: equals and hashCode depend only on fields that never change, so the object is safe as a map key. A mutable key that changes after insertion becomes unfindable.",
          "Compare a mutable object with setters against an immutable one with copy methods. The mutable one avoids allocation, but every sharing site needs a defensive copy. I choose immutable. A test puts a range in a map, tries to change it through every public method, and asserts that lookup by the original still works and the original values are unchanged.",
        ],
        Senior: [
          "Numbers: a mutable key in a map of 10 million entries is a silent bug, because a changed hash lands in a different bucket and the entry cannot be found. An immutable range of two 8-byte fields plus a 16-byte header is about 32 bytes, so 10 million of them are about 320 MB, and a copy on change costs another 32 bytes. Immutable objects can be shared by 64 threads with no locks, since nothing can change.",
          "Invariant: construction validates, so no other code ever sees an invalid range. Publish the object through a safe path so that other threads see the final field values. Where a change is frequent, such as a counter updated millions of times per second, immutability is the wrong tool, so keep a mutable owner and expose immutable snapshots.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: a class holds a list of tags and has getTags() returning that list. A caller does getTags().add(“x”) and changes the object from outside. The fix is to return an unmodifiable view, or a copy, so that add fails or changes only the copy. A test calls add on the result and asserts the object’s tags are the same as before.",
        ],
        "Mid-level": [
          "Two plausible answers are to return a copy each time, or to return an unmodifiable view of the stored list. A copy is safe even if the owner changes later, but costs O(n) per call. A view is free but still shows later changes made by the owner. I choose an immutable list stored once at construction, so a view is both free and stable, and I copy on the way in.",
        ],
        Senior: [
          "The assumption that matters most is that nested objects inside the collection are immutable too. An unmodifiable list of mutable elements is still mutable through the elements. The evidence that would change my decision is a test that mutates an element obtained from the list: if the original object’s equality or hash changes, I would deep-copy on input or make the element type immutable.",
        ],
      },
    },
    "oral-batch-operations": {
      opening: {
        Junior: "A batch endpoint accepts up to 100 items in one call. If 97 succeed and 3 fail, how should the response say so?",
        "Mid-level": "How should a batch API describe partial success?",
        Senior: "How should a batch API describe partial success when callers send 1,000 items per batch, 200 batches arrive per second, and the network can drop the response after the work is done?",
      },
      answer: {
        Junior: [
          "Modelling choice: return one result per item, in the same order as the request, and not a single success flag for the whole batch. Each result has the item’s id, a status of OK or FAILED, and an error code when it failed. Invariant: the response has exactly as many results as the request had items. Example: of 100 items, 97 are OK and items 12, 40 and 41 are FAILED with reasons, and the call itself returns a normal response.",
          "The call as a whole fails only when it could not process any item, such as a malformed request or no permission. Limit: callers must read the per-item results, so the documentation should show that, not just the call’s status code.",
        ],
        "Mid-level": [
          "Modelling choice: per-item outcomes with stable item ids supplied by the caller, and a summary with counts of succeeded, failed and skipped. Invariant: every input id appears exactly once in the output, and the batch is not atomic unless the request asks for it. Status codes: the call returns 200 with item errors inside, so partial success is not hidden by a failure code.",
          "Compare all-or-nothing against partial success. All-or-nothing is simpler for callers but one bad item blocks 99 good ones. Partial success needs per-item reporting. I choose partial success by default and an atomic flag for callers that need it. Test: a batch of 5 with the third item invalid returns 4 OK and 1 FAILED with the right id, and a request with duplicate ids is rejected before any item runs.",
        ],
        Senior: [
          "Numbers: 200 batches per second at 1,000 items is 200,000 item results per second, so keep each result small, about 50 bytes, which is 10 MB per second of response. Limit the batch to 1,000 items and the request body to a fixed size. Each item carries a caller-supplied id used as an idempotency key, so a lost response can be answered by repeating the same request.",
          "Invariant: an item with a given id has at most one effect, no matter how many times the batch is sent. Hazard: the response is dropped after the work is done, so the caller retries the whole batch, and the server must return the stored result for items already done. Store item results for at least 24 hours. Report per-item latency and the failure rate by error code, and alert when the failed share passes 5 percent.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: item 40 failed because a downstream service timed out. The caller sends a new request containing only item 40, with the same id “i-40”. If the first attempt never took effect, the item now succeeds. If it did take effect, the server returns the stored result for “i-40” and does not apply it twice, so the caller sees OK either way.",
        ],
        "Mid-level": [
          "Two plausible answers are that retrying one item creates a new operation, or that it is the same operation repeated. A new operation is simple but can duplicate an effect that happened before the timeout. A repeat with the same id is safe. I choose the repeat, with the id as an idempotency key and stored results. A request that reuses an id with different content is rejected as a conflict.",
        ],
        Senior: [
          "The assumption that matters most is that item ids are unique and stable across retries. The evidence that would change my decision is data showing callers regenerate ids on retry, for example the same business item appearing under two ids within an hour. If that happens in more than 0.1 percent of retries, I would derive the key from the item’s content and the caller, as a second line of defense.",
        ],
      },
    },
    "oral-scheduling": {
      opening: {
        Junior: "A scheduler runs jobs, and some jobs must wait for others to finish. How would you model the dependencies between jobs?",
        "Mid-level": "How would you model dependencies between scheduled jobs?",
        Senior: "How would you model dependencies between scheduled jobs when 20,000 jobs exist, each has up to 10 prerequisites, and teams edit the dependencies while the scheduler is running?",
      },
      answer: {
        Junior: [
          "Modelling choice: a directed graph where each job lists the jobs it waits for. A job is ready when all of its prerequisites have succeeded. Invariant: the graph has no cycle, because a cycle means a job waits for itself and never runs. Example: report waits for load, and load waits for fetch. The run order is fetch, load, report, and report never starts before load succeeds.",
          "Store, for each job, the number of unfinished prerequisites. When a job finishes, reduce the count of the jobs that wait for it, and start any whose count reaches 0. Limit: a failed prerequisite must be handled, either by skipping the dependents or by retrying it.",
        ],
        "Mid-level": [
          "Modelling choice: a JobGraph class owns the edges and is the only place that can add or remove a dependency. Interfaces: addDependency(job, prerequisite), ready(): List<Job> and markDone(job). Invariant: the graph stays acyclic after every call, and a job is ready only when all of its prerequisites are done. Failure policy: a failed prerequisite marks dependents as blocked, not as failed, so a rerun can resume.",
          "Compare checking for cycles at every edge addition against checking only when the schedule is built. Checking at each addition costs O(V + E) per change but means the graph is never invalid. Checking later lets a bad edit sit until the next run. I choose to check at every change. A test adds a to b, b to c and then c to a, and asserts the third call is rejected and the graph is unchanged.",
        ],
        Senior: [
          "Numbers: 20,000 jobs with up to 10 prerequisites is at most 200,000 edges, about 1.6 MB at 8 bytes each, so the whole graph fits in memory and a full cycle check of V + E is about 220,000 steps, well under 10 milliseconds. Run the check on every edit, inside the same lock that applies it, so the graph is only ever replaced by a valid one.",
          "Invariant: every published version of the graph is acyclic. Edits during a run are applied to a copy and published atomically, and running jobs keep the version they started with. A rejected edit returns the cycle as a list of job ids, so the author sees what to fix. Hazard: two concurrent edits that are each valid but together form a cycle, so edits are serialized through one writer.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: report waits for load, and load waits for fetch. An editor now makes fetch wait for report. The check follows what each job waits for, starting from fetch: report, then load, then fetch again, which closes a cycle. The edit is rejected with the path fetch, report, load, fetch, and the graph stays as it was. The scheduler never sees the cycle.",
        ],
        "Mid-level": [
          "Two plausible answers are for the graph class to reject the edit, or for the caller that submits it to check first. The caller can give a friendlier message, but a second caller may forget the check. The graph class is the only one that can guarantee the invariant. I choose the graph class to reject, and let callers show a friendly message from the error’s cycle path.",
        ],
        Senior: [
          "The assumption that matters most is that edits are serialized, so the check and the apply see the same graph. The evidence that would change my decision is a concurrency test that submits 100 conflicting edits in parallel: if any pair of individually valid edits leaves a cycle, the check and the apply are not in one atomic step, and I would move the check inside the writer’s lock.",
        ],
      },
    },
  },
};
