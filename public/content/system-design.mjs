// Level-specific openings and model answers for System design.
export default {
  complete: true,
  practical: {
    "short-links-for-tickets": {
      opening: {
        Junior: "Design expiring short links for support tickets at a company with 50 agents. A revoked link must stop redirecting within one minute. Start from one server and one database.",
        "Mid-level": "Design expiring short links for support tickets. A revoked link must stop redirecting within one minute. Peak redirect traffic is 200 requests per second.",
        Senior: "Design expiring short links for support tickets across two regions. Peak redirect traffic is 40,000 requests per second, the service stores 500 million links, and a revoked link must stop redirecting within one minute.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one stateless web server and one PostgreSQL table, links(code PRIMARY KEY, ticket_id, url, expires_at, revoked_at). Creating a link generates a random 8-character code from 62 symbols and inserts it. Trace GET /s/Ab3dE9xQ: the server looks the code up by primary key. If the row exists, is not revoked and expires_at is in the future, it answers 302 with the destination. Revoking sets revoked_at, so the very next lookup stops redirecting.",
          "Failure: if the database is down, the server cannot know whether the link is valid, so it returns 503 with a short retry page and never redirects blindly. An unknown, expired or revoked code returns 404 or 410 with a generic message. Sizing: 62^8 is about 2 x 10^14 codes, so collisions are rare, and an insert that hits a duplicate key retries with a new code.",
        ],
        "Mid-level": [
          "Traffic and sizing: 200 redirects per second is 200 x 86,400 = 17.3 million a day. Each lookup is one primary-key read, so one database could serve it, but an in-process cache with a 30-second TTL cuts reads. If 90 percent of requests hit cached codes, the database sees 20 reads per second. A revoked link is stale for at most 30 seconds, inside the one-minute limit. Data model: links(code PK, url, expires_at, revoked_at).",
          "Bottleneck and failure: three app servers each take about 67 requests per second, and each has its own cache, so the hit rate dips after a deploy. If the database fails over, cached entries keep serving for up to 30 seconds, then lookups for uncached codes fail. Fail closed: past the TTL return 503 rather than a stale redirect, because a revoked link must not work. Recovery: the replica is promoted in about 30 seconds, caches refill on demand, and the database peaks at 200 reads per second for a few seconds, which it handles.",
        ],
        Senior: [
          "Capacity: 40,000 redirects per second peak. At 500 million links, with an 8-byte code, a 120-byte URL and 22 bytes of timestamps, about 150 bytes a row, the table is 75 GB, which fits in memory on a replica. Data model: link(code, url, expires_at, revoked_at). Put an edge cache with max-age 30 in front, so revocation lag is at most 30 seconds plus replication lag. At a 95 percent edge hit rate the origin sees 2,000 reads per second, about 1,000 per region, which two app servers per region handle at 500 requests per second each.",
          "Regional failure during a tenfold spike: the spike is 400,000 redirects per second and one region fails. The surviving region must serve all of it, which at a 95 percent hit rate is 20,000 origin reads per second, handled by 4 replica nodes at 5,000 reads per second each. If cold caches drop the hit rate to 80 percent, origin load becomes 80,000 reads per second, so keep headroom for 16 nodes or return 503 for uncached codes. RPO is under 5 seconds with asynchronous replication, and RTO is 2 minutes for DNS and promotion, while redirects continue from edge caches.",
          "A revocation made in the last 5 seconds can be lost at promotion, which is the declared RPO, so replay revocations from the audit log before re-enabling link creation. Rollback signal: if p99 redirect latency stays above 200 ms for 5 minutes, or the 5xx rate stays above 1 percent after failover, shift traffic back. Alert if the access log shows any redirect for a revoked link more than one minute after revocation.",
        ],
      },
    },
    "notification-preferences": {
      opening: {
        Junior: "Design delivery of email and in-app alerts for an app with 10,000 users. Each user can set quiet hours, and a retry must respect a preference changed a minute ago.",
        "Mid-level": "Design delivery for email and in-app alerts with per-user quiet hours, for 5 million users who receive 20 alerts a day each. A retry must respect a recently changed preference.",
        Senior: "Design delivery for email and in-app alerts with per-user quiet hours for 100 million users in two regions. The system sends 1 billion alerts a day, with bursts ten times higher after an outage, and a retry must respect a recently changed preference.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one app server, one PostgreSQL database and one worker process. Tables: notification(id, user_id, channel, payload, status, send_after) and prefs(user_id, quiet_start, quiet_end, tz). An alert event inserts a notification row with status pending, which is the durable intent. The worker loops: pick rows with status pending and send_after <= now(), read the user's current prefs, send if outside quiet hours, otherwise set send_after to the end of quiet hours.",
          "Trace: user 42 has quiet hours 22:00 to 07:00 and an alert arrives at 23:00. The worker reads prefs, sees quiet hours, and sets send_after to 07:00 the next day. A retry after an email failure also re-reads prefs, so a change made one minute earlier is honored. Failure: if the email provider is down, the row stays pending and the worker retries with growing waits, while the in-app inbox still shows the alert. The service that raised the alert sees success, because the intent was stored.",
        ],
        "Mid-level": [
          "Sizing: 5 million users x 20 alerts is 100 million alerts a day, about 1,160 a second on average (100e6 / 86,400) and perhaps 5,000 a second at peak. Rows of about 300 bytes add 30 GB a day, so keep 7 days hot, 210 GB, and archive the rest. Data model: notification(id, user_id, channel, status, send_after, attempt). Evaluate preferences at send time, not at enqueue time, reading prefs from a cache with a 10-second TTL.",
          "Bottleneck: the email provider rate limit, say 1,000 messages a second, not the database. Email is 40 percent of alerts, 2,000 a second at peak, so the queue grows by 1,000 a second, and a 10-minute peak holds 600,000 messages. Normal email load is about 463 a second, leaving 537 a second of spare capacity, so the backlog drains in about 19 minutes. Failure: a worker that crashes after sending leaves the row pending, so send with a stable idempotency key per notification and channel. A preference change invalidates the cache entry, so the next retry sees it within 10 seconds.",
        ],
        Senior: [
          "Capacity: 1 billion alerts a day is 11,574 a second on average, and a tenfold burst is about 115,700 a second. Rows of 300 bytes add 300 GB a day. Partition by user_id hash into 256 shards, so each shard sees about 450 alerts a second at burst. Data model: notification(user_id, id, channel, status, send_after, attempt, pref_version). Preferences are small, 100 million x 100 bytes = 10 GB, and are replicated into a cache in each region.",
          "Regional failure during the burst: region A fails with undelivered intents in its queue. Intents replicate asynchronously to region B with a lag of about 3 seconds, so RPO is 3 seconds, up to 350,000 alerts at the burst rate that may be lost or redelivered. Choose redelivery over loss: replay the last 60 seconds from the source events, deduplicated by notification id. RTO is 5 minutes. Each retry sends only if the stored pref_version at send time is current.",
          "Rollback signal: after traffic moves, watch the duplicate-send rate and the quiet-hours violation rate. If violations exceed 0.01 percent of sends, or the oldest pending intent is older than 10 minutes, stop the replay and drain region B alone. Replaying 60 seconds of burst is about 6.9 million intents, so throttle the replay to fit under provider limits and let fresh alerts go first.",
        ],
      },
    },
    "nearby-couriers": {
      opening: {
        Junior: "Design a service that offers a delivery to the nearest available couriers in one city with 200 couriers. Locations update every few seconds, and one courier must never accept two deliveries.",
        "Mid-level": "Design a service that offers a delivery to the nearest available couriers in a city with 20,000 couriers. Locations update every 5 seconds, and one courier must never accept two deliveries.",
        Senior: "Design a service that offers a delivery to the nearest available couriers across 50 cities and 500,000 couriers. Locations update every 5 seconds, the lunchtime peak is three times the average, and one courier must never accept two deliveries, even when a region fails over.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one app server and one PostgreSQL table, courier(id, lat, lng, status, delivery_id, updated_at). 200 couriers sending a location every 5 seconds is 40 updates a second, which one database handles easily. To find the nearest, filter status = 'available' and a bounding box around the pickup point, compute the distance for the few rows left, sort and offer the delivery to the 3 closest. With 200 rows even a scan works, and an index on (lat, lng) keeps it fast as the table grows.",
          "Claim: the first courier to accept runs UPDATE courier SET status = 'busy', delivery_id = 77 WHERE id = 12 AND status = 'available'. The database applies updates to one row one at a time, so if two deliveries race for courier 12, one update changes 1 row and the other changes 0 and is told the courier is gone. Failure: offers older than 30 seconds expire, and a courier who has not reported for 60 seconds is left out of searches.",
        ],
        "Mid-level": [
          "Sizing: 20,000 couriers reporting every 5 seconds is 4,000 location writes a second. Updating a database row for each is heavy, so keep live positions in memory, in a store such as Redis, and write a position to the database only once a minute for history, about 333 writes a second. Index: divide the city into geohash cells at precision 6, about 1.2 km by 0.6 km each, and keep a set of available courier ids per cell. A courier who crosses a cell border is removed from the old set and added to the new one in one pipeline.",
          "Search: read the pickup cell and its 8 neighbours, which cover about 3.6 km by 1.8 km. 20,000 couriers over roughly 400 cells is 50 a cell, so a search reads about 450 ids, sorts them by distance and offers the delivery to the 5 closest. If fewer than 3 are found, widen to the next ring of cells.",
          "Claim and failure: offering is not claiming. When a courier accepts, run an atomic compare-and-set, such as a Lua script, that sets status to busy only if status is available and the offer id still matches. Of two competing accepts only one succeeds. Offers carry a 20-second lease, so a courier who never answers is released. If the memory store fails, the replica takes over in about 30 seconds, positions refill within 5 seconds as couriers report again, and claims fail closed with a retry message meanwhile.",
        ],
        Senior: [
          "Capacity: 500,000 couriers reporting every 5 seconds is 100,000 location writes a second on average and 300,000 at the lunchtime peak. Partition by city. 50 cities average 10,000 couriers and 2,000 writes a second, but the busiest city may hold 10 percent, 50,000 couriers and 30,000 peak writes a second, so split large cities by groups of cells. Live state is small, 500,000 x 100 bytes is 50 MB, so the load is writes, not storage. Persist history in batches, not per update.",
          "Index and claim: use H3 cells at resolution 8, about 0.74 km2 each, held per city shard as sets of available courier ids, and search by growing rings from the pickup cell, 7 cells then 19, until 5 candidates are found. Searches are rare: 2 million deliveries a day is 23 a second on average and about 70 at peak. The courier record lives on exactly one shard, and accept is a conditional write on status and version, so two deliveries cannot both win, even if offers came from two regions.",
          "Regional failure: each city shard has a replica in another region, replicating positions asynchronously with a lag of about 2 seconds. Stale positions are harmless because couriers report again within 5 seconds. Claims are different, so write them to a quorum, adding one cross-region round trip of about 30 ms. Then RPO for claims is zero and a promoted replica never offers a busy courier. RTO is about 1 minute. Alert on any courier with two active deliveries, which must stay at zero, and pause new offers in a city if claim p99 stays above 500 ms for 5 minutes.",
        ],
      },
    },
    "artifacts-near-developers": {
      opening: {
        Junior: "Design a build artifact service for 40 developers in three offices on three continents. Artifacts are immutable files up to 2 GB, and some are private to one team.",
        "Mid-level": "Design a build artifact service serving large immutable files to teams on three continents. Builds publish 2,000 artifacts a day of 500 MB each, and developers on every continent download them.",
        Senior: "Design a build artifact service serving large immutable files to teams on three continents. Builds publish 200,000 artifacts a day averaging 200 MB, a tenfold download burst can hit one region, a region can fail, and private artifacts need signed, expiring access.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one metadata service with a PostgreSQL table, artifact(id, sha256, size, team, created_at, object_key), and one object storage bucket for the bytes. Upload: the client asks for an upload URL, sends the file straight to storage, then commits the metadata with the SHA-256, which the server verifies. Download trace: the client calls GET /artifacts/{id}, the server checks the team permission, and returns a signed URL that expires in 10 minutes. The client downloads the bytes from storage.",
          "Failure: if the metadata database is down, the caller sees 503 and retries, and nothing is served from storage without a metadata check, so private files stay private. If storage fails mid-download, the client resumes with a range request and verifies the SHA-256 at the end. A 2 GB file at 100 MB/s from the nearest copy takes 20 seconds, but across an ocean at 10 MB/s it takes 200 seconds, which is why each continent needs a copy.",
        ],
        "Mid-level": [
          "Sizing: 2,000 artifacts x 500 MB = 1 TB of new data a day, so 365 TB a year before cleanup. Replicating to the other two continents moves 2 TB a day, about 23 MB/s on average. Download peak: 300 developers pulling a 500 MB artifact within 10 minutes is 150 GB in 600 seconds, 250 MB/s, which is 2 Gbps. Data model: artifact(id, sha256, size, team) and replica(artifact_id, region, state).",
          "Bottleneck and cold cache: the first download in a region of a new artifact crosses the ocean, and at 10 MB/s a 500 MB file takes 50 seconds. So replication starts at publish time for hot teams, and other artifacts are pulled through a regional cache on first request. Failure: if replication to one continent lags by 20 minutes, the metadata marks the replica pending and the client is sent to the nearest region that has the file, or gets a 202 with a retry-after. Recovery: a repair job compares replica rows and checksums hourly.",
        ],
        Senior: [
          "Capacity: 200,000 artifacts x 200 MB = 40 TB a day, 14.6 PB a year, so move cold artifacts to a cheaper tier after 30 days. Replication to the other two continents moves 80 TB a day, 926 MB/s on average, which is 7.4 Gbps sustained, so use a dedicated link and compression. If each artifact is pulled 5 times, downloads are 200 TB a day, 2.3 GB/s, and a tenfold burst is 23 GB/s, which only edge caches absorb. Data model: artifact(id, sha256, size, team, tier) and replica(artifact_id, region, state).",
          "Regional failure during a burst: if Europe fails while carrying the burst, clients fail over to the nearest region by DNS, so RTO is 2 minutes. Replication is asynchronous, so artifacts published in the last 5 minutes may exist only in Europe. At 40 TB a day that is 463 MB/s x 300 s = 139 GB unreplicated. Acceptable loss: CI rebuilds those artifacts, so RPO is 5 minutes of builds, with an alert when replica lag exceeds 10 minutes.",
          "Private artifact access uses signed URLs of 10 minutes, bound to the team and the artifact, so a failover region honors the same keys. Rollback signal: if the SHA-256 mismatch rate rises above 0.001 percent, or the cache hit rate in the surviving region falls below 60 percent for 10 minutes, stop shifting traffic and serve from a pull-through cache with a global request limit, so the origin region is not overwhelmed by cold fetches.",
        ],
      },
    },
    "telemetry-under-overload": {
      opening: {
        Junior: "Design ingestion for measurements from 1,000 devices that each send a reading every 10 seconds. Operators need recent trends and must see when data was dropped.",
        "Mid-level": "Design ingestion for bursty device measurements from 100,000 devices that normally report every 10 seconds and report every second after an outage. Operators need recent trends and must see when data was dropped.",
        Senior: "Design ingestion for 5 million devices that report every 10 seconds, with a tenfold burst after a regional outage. Operators need trends within 30 seconds and must see when and where data was dropped.",
      },
      answer: {
        Junior: [
          "Smallest deployment: devices POST batches to one ingest server, which appends them to a bounded in-memory queue, and a worker writes rows to a table readings(device_id, ts, value). 1,000 devices every 10 seconds is 100 readings a second, a few KB a second, so one server and one database are enough. Trace: a device sends 10 readings, the server returns 202 once the batch is in the queue, and the worker inserts them. Operators query the last hour of averages per device.",
          "Overload and drops: the queue is bounded at 10,000 readings. When it is full the server returns 429 with a Retry-After header, and the device keeps its readings for retry up to its own limit. Every drop increments a counter by device and reason, and the server stores dropped(device_id, minute, count), so a chart shows gaps as known loss, not as a quiet device. If the database is down, the device sees 202 until the queue fills, then 429.",
        ],
        "Mid-level": [
          "Sizing: 100,000 devices every 10 seconds is 10,000 readings a second, and every second is 100,000 a second. At 50 bytes a reading, 100,000 a second is 5 MB/s, and a day at the normal rate is 864 million readings, 43 GB. One database node takes about 20,000 inserts a second in batches, so the burst is 5 times too high. Put a durable log in front, partitioned by device_id into 16 partitions. Data model: reading(device_id, ts, value).",
          "Design: ingest nodes append batches to the log and return 202, and consumers write 1,000-row batches to storage. A 60-second burst at 100,000 a second against 20,000 a second of capacity builds a backlog of 4.8 million readings. After the burst, arrivals return to 10,000 a second, leaving 10,000 spare, so the backlog drains in 480 seconds. Operators see lag as the age of the oldest unconsumed message. If lag passes 15 minutes, keep every 10th reading per device and record dropped counts per device and minute.",
        ],
        Senior: [
          "Capacity: 5 million devices every 10 seconds is 500,000 readings a second, and a tenfold burst is 5 million a second, 250 MB/s at 50 bytes. A day at the normal rate is 43.2 billion readings, 2.2 TB. Use a partitioned log with 200 partitions, 25,000 readings a second each at burst. Data model: reading(device_id, ts, value) and rollup(device_id, minute, min, max, avg, count), written by stream aggregation, so operators query one-minute rollups, not raw rows.",
          "Regional failure during a burst: region A fails and devices reconnect to region B, which then receives the whole fleet-wide burst of 5 million readings a second. Provision B for 1.5 million a second and shed the rest deliberately: keep alarm readings and a 1-in-5 sample of normal readings. Each shed reading increments a per-region, per-device-class counter, so loss is quantified. RPO is about 5 seconds of A's log not yet replicated, 2.5 million readings at the normal rate. RTO is 3 minutes.",
          "Trend freshness is 30 seconds, so the rollup stream must keep its lag under 30 seconds, and an alert fires when the oldest unprocessed reading is older than 20 seconds. Rollback signal: if lag exceeds 120 seconds for 5 minutes in region B, or the drop ratio rises above the planned 80 percent, lower the sampling rate so fewer samples are kept, and page. When region A returns, replay its log into storage with lower priority than live data.",
        ],
      },
    },
    "rules-at-the-edge": {
      opening: {
        Junior: "Design distribution of feature flags to 5,000 mobile clients that are sometimes offline. A bad flag update must be reversible.",
        "Mid-level": "Design distribution of feature flags to 2 million intermittently connected clients that each check in about once an hour. A bad update must be reversible.",
        Senior: "Design distribution of feature flags to 100 million intermittently connected clients in three regions, with a tenfold check-in spike after a regional outage. A bad update must be reversible within 5 minutes for connected clients.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one server stores the flag set as a versioned JSON document in a table, snapshot(version, body, created_at). Clients call GET /flags?since=41 with their current version, and the server returns 304 if they are current, or the new snapshot with version 42. The client stores the snapshot on disk and evaluates flags locally, so offline clients keep working with the last snapshot. Rollback publishes version 43 with the old content, not a deletion of 42.",
          "Safe defaults: each flag in the code has a default, and a client with no snapshot uses the defaults. If the server is down, the app sees no change and keeps the stored snapshot, and if the snapshot is older than 7 days, risky flags fall back to defaults. Trace: a client at version 41 comes online, gets version 42 with the bad flag, the operator publishes 43, and the client's next check-in moves it to 43.",
        ],
        "Mid-level": [
          "Sizing: 2 million clients each checking in hourly is 556 requests a second on average. A reconnect storm, such as everyone returning after an outage, could be 10 times that, 5,560 a second. A snapshot of 20 KB would be 111 MB/s in the worst case without caching, so use a CDN with ETag, and only changed clients download the body. Data model: snapshot(version, body, sha256) and rollout(flag, percent, version).",
          "Rollback: a bad update at version 42 is reverted by publishing 43 with the earlier content, so every client moves forward and version numbers never go backward. Monitor adoption: clients report their snapshot version on each check-in, and a dashboard shows the share on 43. With uniform hourly check-ins, 50 percent of online clients pick up 43 within 30 minutes and all within 60 minutes, and offline clients pick it up when they reconnect. Failure: if the config server is down, clients keep their snapshot and nothing changes.",
        ],
        Senior: [
          "Capacity: 100 million clients checking in hourly is 27,778 requests a second, and a tenfold spike is 277,800 a second. With 304 responses of 300 bytes that is 83 MB/s, plus a 20 KB body for clients that need an update. A CDN with a 30-second max-age absorbs it, so the origin sees about one request per edge node per 30 seconds per version. Data model: snapshot(version, sha256, body), signed with a key that clients pin.",
          "Regional failure during the spike: the control plane writes versions in one primary region and replicates snapshot objects to every region with a lag under 10 seconds, so RPO for a new flag version is 10 seconds and the previous version is always available. RTO for the control plane is 10 minutes, while reads continue from edge caches and client storage, so clients see no outage. Rollback signal: a client crash or error rate on version 42 above 2 times baseline for 3 minutes triggers an automatic publish of 43 with the last known-good content.",
          "Adoption of the rollback is measured by the share of check-ins reporting 43, which should reach 90 percent of push-connected clients within 5 minutes, while polling clients follow at their next check-in. Pushing to every client would need 100 million connections at 100,000 per node, 1,000 nodes, so push only to active sessions, about 5 percent, 5 million clients on 50 nodes, and let the rest poll.",
        ],
      },
    },
    "reliable-webhooks": {
      opening: {
        Junior: "Design event delivery to customer endpoints for a product with 100 customers. Endpoints can be down for hours, and customers need replay after recovery.",
        "Mid-level": "Design event delivery to customer endpoints that can be down for hours, for 5,000 customers and 10 million events a day. Customers need replay after recovery.",
        Senior: "Design event delivery to 200,000 customer endpoints at 2 billion events a day, with a tenfold spike after an outage. Endpoints can be down for hours, one slow customer must not delay others, and customers need replay for 7 days.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one PostgreSQL database, one API server and one delivery worker. Events go in event(id, customer_id, type, payload, created_at), and each delivery in delivery(event_id, endpoint_id, status, attempt, next_at). The worker picks pending deliveries with next_at <= now(), POSTs the payload with a signature header and the event id, and marks it delivered on a 2xx within 10 seconds. A failure schedules the next attempt with growing waits: 1 minute, 5 minutes, 30 minutes, 2 hours.",
          "Trace: an invoice.paid event is stored, a delivery row is created, the worker sends it, and the customer's server returns 500. The attempt count rises and next_at moves 1 minute ahead. The customer's endpoint must be idempotent by event id, because a retry after a timeout can deliver twice. Replay: after recovery the customer calls POST /endpoints/{id}/replay?from=2024-05-01T00:00Z, which creates new deliveries for stored events. The event producer always sees success, because the event is stored first.",
        ],
        "Mid-level": [
          "Sizing: 10 million events a day is 116 a second on average, with peaks near 600 a second, and with 1.5 attempts per event about 900 requests a second. Event rows of 1 KB are 10 GB a day, so 30 days of replay is 300 GB. Data model: delivery(endpoint_id, event_id, status, attempt, next_at), with an index on (next_at) WHERE status = 'pending'. Retry schedule: exponential with jitter, capped at 6 hours, giving up after 3 days.",
          "Fairness and failure: one down customer with 100,000 queued deliveries must not block the others, so workers take from per-endpoint queues round-robin with at most 5 deliveries in flight per endpoint. A circuit breaker pauses an endpoint after 20 consecutive failures and probes once a minute. Every delivery carries the event id, and customers are told to store ids for 7 days. Recovery: a paused endpoint keeps its queue, and replay restarts it at the customer's pace.",
        ],
        Senior: [
          "Capacity: 2 billion events a day is 23,148 a second on average, and a tenfold spike is about 231,000 a second. At 1 KB an event that is 2 TB a day, so 7 days of replay is 14 TB. Shard queues by endpoint_id across 256 partitions, about 900 events a second per partition at the spike. Data model: delivery(endpoint_id, seq, event_id, status, next_at), with seq per endpoint so replay is a range read.",
          "Regional failure during the spike: the surviving region takes all delivery work. Producers write events to an outbox and resend until they receive a replicated acknowledgement, so no acknowledged event is lost. Events accepted but not yet replicated, up to 5 seconds, about 1.2 million at the spike rate, are resent by the outbox, and the event id removes the duplicates. So RPO is zero for acknowledged events, and RTO is 5 minutes.",
          "Fairness at scale: a per-endpoint concurrency cap of 5 and a per-customer cap keep one slow customer from taking all workers, and queue age per endpoint, not queue depth, is the alert signal. Rollback signal: if the delivery success rate for healthy endpoints drops below 99 percent, or the oldest delivery for a healthy endpoint is older than 5 minutes, stop the replay into the recovered region and deliver live events only.",
        ],
      },
    },
    "search-permissions": {
      opening: {
        Junior: "Design search across internal documents for a company with 500 people. A user removed from a team must quickly lose access to indexed content.",
        "Mid-level": "Design search across 20 million internal documents for 20,000 users. A user removed from a team must lose access to indexed content within one minute.",
        Senior: "Design search across 2 billion internal documents for 500,000 users, at 5,000 queries a second. A user removed from a team must lose access to indexed content within one minute, even during a regional failure and a tenfold spike.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one search index and one permissions table in a database. Each indexed document stores an acl field listing the team ids that may read it, and the index query filters on the teams of the caller. Trace: Priya searches for budget, the API looks up her teams (finance, hr), asks the index for budget with the filter acl in (finance, hr), and returns the hits with titles and snippets. When Priya leaves finance, her team list is read at query time, so finance documents disappear from her next search.",
          "Failure: if the permissions service is down, the search API fails closed and returns 503, because showing documents without checking access is worse than showing none. Stale risk: the acl field in the index can lag behind a document's real sharing, so the API checks access in the source system for the top 20 hits before returning snippets. A removed user's cached results must also expire, so no result cache is shared across users.",
        ],
        "Mid-level": [
          "Sizing: 20 million documents at 5 KB of text is 100 GB of source and about 30 GB of index, which fits on 3 nodes. 20,000 users at 10 searches a day is 200,000 searches, 2.3 a second on average and about 30 at peak. Data model: doc(id, source, acl_version, acl[]) and membership(user_id, team_id, version). The user's team set is resolved at query time, so a removal takes effect once the permission cache expires, set to 15 seconds.",
          "Revocation delay is measured end to end, from the membership change event to the first query that no longer returns the document. Components: event delivery 2 seconds, cache TTL 15 seconds, and a post-filter on the top 50 hits against the source of truth, so the total stays under 20 seconds, within the one-minute limit. Failure: if the index is rebuilding and stale, the post-filter still blocks access. Recovery: a nightly job compares the index acl with the source and reports mismatches.",
        ],
        Senior: [
          "Capacity: 2 billion documents at 1 KB of indexed data each is 2 TB, about 40 shards of 50 GB. 5,000 queries a second over 40 shards is 200,000 shard requests a second, 5,000 per shard. Data model: doc(id, acl_groups[]) and user_groups(user_id, group_ids[], version). Users can belong to 500 groups, so put the group filter in the query as a terms filter with a cached bitset per group, and keep each user's group list in a cache with a 10-second TTL.",
          "Regional failure during a tenfold spike: 50,000 queries a second land on the surviving region. With 3 replicas per shard, each replica takes 16,700 shard queries a second, above one node's 5,000. Lower the result size to 20, rely on cached group bitsets, and add replicas up to 10 per shard, 400 nodes, so each takes 5,000. Membership events replicate with under 5 seconds of lag, so RPO for ACL changes is 5 seconds, and the post-filter against the source of truth closes that window. RTO is 10 minutes.",
          "Rollback signal: a synthetic user whose membership is removed every minute, then searched for a known document, must see zero hits within 60 seconds. If the probe sees a hit after 60 seconds, or the permission cache hit rate falls below 80 percent and the permission service exceeds its latency target, stop serving from the failover region's index and apply the post-filter on every hit.",
        ],
      },
    },
    "reservation-expiry": {
      opening: {
        Junior: "Design a seat reservation service for one venue with 500 seats. A hold lasts five minutes, and a payment can arrive after the hold has expired.",
        "Mid-level": "Design a limited-seat reservation service for 50,000 seats a day across 200 events, where holds expire after five minutes and payment can arrive late. A popular sale opens with 2,000 hold requests a second.",
        Senior: "Design a limited-seat reservation service for 20 million seats across 100,000 events, where holds expire after five minutes and payment can arrive late. A popular sale produces 100,000 hold requests a second, and a region can fail during it.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one app server and one PostgreSQL table, seat(event_id, seat_no, state, holder, hold_expires_at). A hold is one atomic statement: UPDATE seat SET state = 'held', holder = :user, hold_expires_at = now() + interval '5 minutes' WHERE event_id = :e AND seat_no = :s AND (state = 'free' OR (state = 'held' AND hold_expires_at <= now())); and the caller checks that one row changed. If zero rows changed, the seat is taken and the caller sees 409.",
          "Trace: Ana holds seat 12 and pays at minute 4, and the payment handler runs UPDATE ... SET state = 'sold' WHERE holder = Ana AND state = 'held' AND hold_expires_at > now(). If the payment arrives at minute 6 and the seat is free or held by Ben, the update changes nothing, so the payment is refunded or Ana is offered another seat. If the payment provider is down, the hold expires after five minutes, the caller sees a retry message, and no seat stays stuck.",
        ],
        "Mid-level": [
          "Sizing: a popular sale opens with 2,000 hold requests a second against the 500 seats of one event, so contention is on a few hundred rows. One database primary can run about 5,000 simple updates a second, so one node handles the peak, and single-statement compare-and-set avoids long locks. 50,000 seats at 100 bytes is 5 MB, so the working set is tiny. Data model: seat(event_id, seat_no, state, holder, hold_expires_at, version).",
          "Expiry races: a hold is valid only while hold_expires_at > now() on the database clock, so the sweeper is only housekeeping. It runs every 10 seconds and frees expired holds. At most 50,000 holds are live at once, so it scans a small partial index on hold_expires_at WHERE state = 'held'. Late payment: the webhook carries the holder id and is checked against the seat. If the seat was resold, refund automatically and record it for reconciliation. Failure: if the primary fails, promote the replica within 30 seconds, and callers see 503 with retry.",
        ],
        Senior: [
          "Capacity: 100,000 hold requests a second at a sale, concentrated on a few events. Route by event_id and keep each event's seats in one database shard, with 20 shards at 5,000 updates a second each, 100,000 in total if load were uniform. For a hot event, add an admission queue that lets in 3,000 requests a second and gives the rest a waiting-room token or a 429. Data model: seat(event_id, seat_no, state, holder, hold_expires_at, version). The table is 20 million x 100 bytes = 2 GB.",
          "Regional failure during the spike: seat state is the one thing that must not diverge, so each event is owned by one region at a time, with a synchronous replica in a second zone and an asynchronous copy in another region. RPO within the region is zero, and across regions about 2 seconds. After regional failover, the new region rejects holds on events whose last 2 seconds are uncertain until it reconciles with the payment provider's confirmed sales. RTO is 5 minutes. Acceptable loss: no oversold seat, and some customers retry holds made in the last 2 seconds.",
          "Rollback signal: any seat with two sold records, or a reconciliation mismatch above zero, halts sales for that event at once. Also watch the 429 rate and p99 hold latency above 300 ms for 2 minutes, which reverts the admission rate to the last known-good value. Late payments after expiry follow the compensating path, a refund, and the refund queue age alerts above 10 minutes.",
        ],
      },
    },
    "fleet-configuration": {
      opening: {
        Junior: "Distribute configuration to 100 agents on servers. Operators need to see which version each agent runs and recover from a bad configuration.",
        "Mid-level": "Distribute configuration to ten thousand agents that reconnect in bursts. Operators need per-version rollout visibility. Each configuration is 50 KB and changes a few times a day.",
        Senior: "Distribute configuration to 2 million agents in three regions. Agents reconnect in bursts of up to 500,000 in a minute after an outage, each configuration is 200 KB, and operators need per-version rollout visibility and a fast recovery from a bad configuration.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one config server with a table config(version, body, created_at) and a table agent(id, version, last_seen). Each agent polls GET /config?have=7 every 60 seconds with its version, and the server returns 304 or the new body. Before applying, the agent validates the body against a schema and keeps the old config if it is invalid. After applying, it reports its version, so the operator page lists agents by version. Rollback publishes version 9 as a copy of version 7.",
          "Failure: if the server is down, agents keep running on their last valid config and retry with growing waits plus random jitter, so they do not all retry at the same second. A bad config that passes the schema is caught by a canary: roll out to 5 of the 100 agents first, check health for 5 minutes, then continue. The operator tool shows which agents are on 8 and which are still on 7.",
        ],
        "Mid-level": [
          "Sizing: 10,000 agents polling every 60 seconds is 167 requests a second, almost all 304 answers of 300 bytes. A reconnect burst of all 10,000 within 30 seconds is 333 a second. A 50 KB body sent to everyone is 500 MB, which at 333 downloads a second is 16.7 MB/s, fine for one server. Data model: config(version, sha256, body) and agent(id, applied_version, desired_version, last_seen).",
          "Rollout: desired_version is set per cohort, 1 percent, then 10 percent, then 100 percent, each held for 10 minutes unless the agents' health reports stay green. The dashboard counts agents by applied_version and lists agents not heard from in 10 minutes. Failure and recovery: a bad config at 10 percent is reverted by setting desired_version back for that cohort, and agents converge on their next poll within 60 seconds. Agents verify the sha256 and refuse partial downloads.",
        ],
        Senior: [
          "Capacity: 2 million agents polling every 60 seconds is 33,333 requests a second. A burst of 500,000 in one minute is 8,333 reconnects a second, each pulling 200 KB if its version is stale, 1.67 GB/s, so serve bodies from a CDN or regional object storage and spread reconnects with jitter over 5 minutes, which cuts it to 1,667 a second and 333 MB/s. Data model: rollout(config_version, cohort, percent, state) and agent(id, applied_version, health, region).",
          "Regional failure during a tenfold reconnect spike: the control plane runs active-passive, with rollout state replicated asynchronously with a lag under 10 seconds, so RPO is 10 seconds of rollout state, and agents re-send their reports. The data plane, edge-cached config bodies, keeps serving the previous versions while the control plane fails over, so RTO is 10 minutes. Agents cache their last good config on disk and never run without one.",
          "Rollback signal: per-version health, such as agent crash loops or failed health checks above 1 percent for 3 minutes in the 10 percent cohort, stops the rollout automatically and sets desired_version to the last good version. The dashboard shows the share of agents on the good version, which should reach 95 percent of connected agents within 10 minutes. Never delete the previous body until the new version has been healthy for a day.",
        ],
      },
    },
    "customer-usage-meters": {
      opening: {
        Junior: "Design daily usage totals for invoicing 1,000 customers. Input events arrive out of order and may be duplicated.",
        "Mid-level": "Design daily usage totals for invoicing. Input events arrive out of order and may be duplicated. Expect 50 million events a day from 20,000 customers.",
        Senior: "Design daily usage totals for invoicing 2 million customers from 20 billion events a day. Events arrive out of order and may be duplicated, a tenfold spike can follow an outage, and totals must reconcile to the cent.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one database. Events are inserted into usage_event(event_id PRIMARY KEY, customer_id, ts, quantity) with INSERT ... ON CONFLICT DO NOTHING, so a duplicate event id is ignored. A daily job computes totals per customer for the previous UTC day with SELECT customer_id, SUM(quantity) FROM usage_event WHERE ts >= :day AND ts < :day + 1 GROUP BY customer_id, and writes them to usage_daily. Trace: an event for 23:59 arrives at 00:03 the next day and still counts for the earlier day, because the grouping uses event time.",
          "Failure: if the database is down, the sender sees an error and retries with the same event id, so a retry cannot double-count. Out of order: the daily job can run again, and recomputing a day from stored events gives the same total, so a late event just changes the total after the next run. Invoices use totals only after a close time, for example 6 hours after midnight.",
        ],
        "Mid-level": [
          "Sizing: 50 million events a day is 579 a second on average, perhaps 3,000 a second at peak. At 100 bytes an event that is 5 GB a day, and 90 days is 450 GB. Data model: usage_event(event_id, customer_id, ts, quantity) with a primary key on event_id, and usage_daily(customer_id, day, total, status). Deduplicate by event id with a unique index, which costs one index lookup per insert.",
          "Windows and corrections: a day closes 6 hours after its end, when 99.9 percent of events have arrived, and later events go to a correction row, usage_adjust(customer_id, day, delta), applied in the next invoice. Failure and recovery: if the aggregation job fails halfway, it is idempotent, because it overwrites the day's total from the raw events in one transaction. Reconciliation: the sum of usage_daily for a day equals the sum of quantity in the raw events, checked after every run.",
        ],
        Senior: [
          "Capacity: 20 billion events a day is 231,481 a second on average, and a tenfold spike is 2.3 million a second. At 100 bytes an event that is 2 TB a day. Partition a log by customer_id hash into 512 partitions, about 4,500 events a second per partition at the spike, and aggregate in a stream processor that keeps per-customer, per-day sums with a dedup window keyed by event id. Data model: usage_event(customer_id, event_id, ts, quantity). Dedup state covers the open window of 1.5 days, 30 billion ids at 16 bytes, 480 GB, held in a partitioned key-value store, about 1 GB per partition.",
          "Regional failure in the spike: the log is replicated across regions with a lag under 5 seconds, so RPO is 5 seconds, up to about 11.6 million events at the spike rate of 2.3 million a second (1.2 million at the normal rate), which senders resend because they keep events until a replicated write is acknowledged. Duplicates from the resend are removed by event id. RTO is 10 minutes for aggregation, and during it events accumulate in the log, so the day's totals are late but not lost.",
          "Reconcile to the cent: totals are integers in the smallest unit, with a final check that the sum of customer totals equals the sum of raw quantities per partition for the closed day. Rollback signal: a reconciliation difference above zero, or a duplicate-drop rate above 3 times its baseline, blocks invoice generation for that day and triggers a recompute from raw events in the replicated log.",
        ],
      },
    },
    "regional-failover": {
      opening: {
        Junior: "Design failover for a write-heavy account service with one primary region and one standby region. The business accepts five minutes of data loss and one hour of downtime.",
        "Mid-level": "Design failover for a write-heavy account service that takes 2,000 writes a second. The business accepts five minutes of data loss and one hour of downtime.",
        Senior: "Design failover for a write-heavy account service with 20,000 writes a second at peak and 100 million accounts. The business accepts five minutes of data loss and one hour of downtime, and the region can fail during a tenfold traffic spike.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one primary database and app servers in region A, and a standby database in region B that receives the write-ahead log asynchronously, with an app copy in region B turned off. Targets: RPO 5 minutes means the standby may be at most 5 minutes behind, and RTO 1 hour means failover must finish within an hour. A write goes to region A, and the standby lags by a few seconds, well within 5 minutes.",
          "Trace of a failover: region A fails at 10:00. The on-call engineer checks that the standby's last replayed time is 09:59:58, promotes it, starts the app in region B and moves DNS, and by 10:20 callers can write again. The 2 seconds of writes not yet shipped are the data loss, written down for reconciliation. Callers see errors or timeouts between 10:00 and 10:20, with a clear message that the service is recovering, not silent data loss.",
        ],
        "Mid-level": [
          "Sizing: 2,000 writes a second at 1 KB is 2 MB/s of log, 173 GB a day, so the cross-region link needs at least 2 MB/s, and 10 MB/s gives headroom. Monitor replication lag and alert at 60 seconds, a fifth of the 5-minute limit. Data model: every account write carries a monotonically increasing version, account(id, balance, version), so reconciliation can compare versions.",
          "Failure and recovery: at failure the lag was 20 seconds, so about 40,000 writes (2,000 x 20) are missing in region B. Promote the standby, replay any queued events from the upstream request log, and reconcile accounts by version. Restore drill: every quarter, restore the latest backup in a clean environment, run the failover runbook against it and time it, aiming for under 30 minutes, half of the one-hour limit. Fail back only after region A is rebuilt as a replica of region B.",
        ],
        Senior: [
          "Capacity: 20,000 writes a second at 1 KB is 20 MB/s of log, 1.7 TB a day, and a tenfold spike is 200 MB/s, which needs a link of 2 Gbps. 100 million accounts at 2 KB is 200 GB, which restores from a snapshot in about 17 minutes at 200 MB/s (200 GB / 200 MB/s = 1,000 s). Data model: account(id, balance, version, region_epoch), where region_epoch increments on promotion so stale writers are rejected.",
          "Failure during the spike: loss is lag times write rate. At 120 seconds of lag and 200,000 writes a second, 24 million writes are lost, and the 5-minute limit allows 300 seconds, 60 million writes, so alert at 60 seconds of lag and page at 120. Under the spike, shed non-essential writes and queue the rest so lag stays under 5 minutes. RPO target is 5 minutes, with an operating goal of 60 seconds, and RTO target is 20 minutes, with the one-hour limit as a ceiling.",
          "Rollback signal and split brain: promotion increments region_epoch and fences the old primary, so it cannot accept writes if it returns. If after promotion the write error rate stays above 1 percent for 5 minutes, or replication from the new primary back to region A cannot start, hold at a degraded read-only mode rather than failing back. Drill: run a game day twice a year at 10 percent of peak and record the achieved RPO and RTO.",
        ],
      },
    },
    "fair-typing-race": {
      opening: {
        Junior: "Design a real-time typing race for rooms of up to 20 players, with about 100 players online. Players can reconnect, and network latency varies. Sketch the event protocol, start and finish rules, and how the UI recovers after a dropped connection.",
        "Mid-level": "Design a real-time typing race for rooms of up to 20 players. Players can reconnect, and network latency varies. Plan for 50,000 players online at peak. Sketch the event protocol, start and finish rules, and how the UI recovers after a dropped connection.",
        Senior: "Design a real-time typing race for rooms of up to 20 players, with 4 million players online at peak across 200,000 rooms. Players can reconnect, and latency varies. Sketch the event protocol, start and finish rules, and how the UI recovers after a dropped connection.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one WebSocket server holding all rooms in memory, plus a database for results. Protocol: the client sends join(room, player), and the server sends start(text_id, start_at) with a server timestamp. Clients send progress(seq, chars_typed) at most 4 times a second, and the server broadcasts a snapshot of every player's position twice a second. Finish rule: a player finishes when the server has validated all characters against the text, and the order of server-validated finishes is the ranking.",
          "Trace: Ana's browser loses connection at 40 percent. The UI shows a reconnecting banner and keeps counting locally, but her position is whatever the server last accepted. On reconnect she sends resume(room, player, last_seq=57), the server replies with the current snapshot and her accepted position, and the UI resynchronizes to it. If the server process fails, all rooms on it are lost and players see the room closed with a message, which is acceptable for a game.",
        ],
        "Mid-level": [
          "Sizing: 50,000 players in rooms of 20 is 2,500 rooms. Each player sends 4 progress messages a second, 200,000 messages a second inbound. Each room broadcasts 2 snapshots a second of 20 players x 8 bytes = 160 bytes to 20 players, so 2,500 x 2 x 20 = 100,000 outbound messages a second, 16 MB/s. One WebSocket node holds about 10,000 connections, so 5 nodes are needed, and 8 with headroom. Data model: room(id, text_id, start_at, state) and result(room_id, player_id, finish_ms, rank).",
          "Fairness and recovery: each room is owned by one coordinator node chosen by room id, so all events for a room are ordered in one place. Progress is validated against the assigned text and deduplicated by (player, seq). Server arrival times favor low-latency players, so the start time is a server timestamp 3 seconds ahead, clients show a countdown from the server clock offset, and the latency gap is measured per region and disclosed. If a coordinator node fails, its 300 rooms (2,500 / 8) restart as aborted races and players are offered a rematch, and reconnects within 10 seconds resume.",
        ],
        Senior: [
          "Capacity: 4 million players send 4 messages a second each, 16 million inbound messages a second. 200,000 rooms x 2 snapshots x 20 recipients is 8 million outbound a second, about 1.3 GB/s at 160 bytes. At 25,000 connections per node, 4 million players need 160 nodes, so 240 with headroom. Data model: room(id, region, coordinator, text_id, start_at, epoch) and a per-room event log kept for 10 minutes. Route a room to one region by its creator's region, so cross-region latency does not decide a race.",
          "Regional failure during a tenfold spike: tournament peaks bring 40 million players, so use admission control and reject new rooms above twice normal capacity with a queue page. Replicate room metadata and the last snapshot to a second region every second, so RPO is 1 second of progress, and RTO is 60 seconds for a room to restart elsewhere from its snapshot. A race that was more than 50 percent complete with no snapshot is declared void and offered as a rematch.",
          "Fairness guarantee: rank by server-validated completion time measured from the room's shared start, define a tie as completion within 50 ms, and disclose that arrival latency still favors nearby players, measured as the p95 latency gap between regions, for example 80 ms. Rollback signal: if the reconnect failure rate exceeds 5 percent, or p99 snapshot delay exceeds 500 ms for 2 minutes, stop admitting new rooms on the new build or region and roll back to the previous build.",
        ],
      },
    },
    "durable-job-leases": {
      opening: {
        Junior: "Design a work scheduler for 500 jobs an hour, where a worker may crash after applying an external side effect but before acknowledging the job. Define the job lifecycle, what triggers retries, and how operators identify stuck work.",
        "Mid-level": "Design a work scheduler that runs 200 jobs a second, where a worker may crash after applying an external side effect but before acknowledging the job. Define the job lifecycle, what triggers retries, and how operators identify stuck work.",
        Senior: "Design a work scheduler that runs 50,000 jobs a second across two regions, where a worker may crash after applying an external side effect but before acknowledging the job. Define the job lifecycle, what triggers retries, and how operators identify stuck work.",
      },
      answer: {
        Junior: [
          "Smallest deployment: one PostgreSQL table, job(id, state, lease_owner, lease_until, attempt, idempotency_key), and three workers. Lifecycle: queued, running, then succeeded, or failed after the retry budget. A worker claims one job with UPDATE ... SET state = 'running', lease_owner = :me, lease_until = now() + interval '60 seconds' WHERE id = (SELECT id FROM job WHERE state = 'queued' OR (state = 'running' AND lease_until < now()) ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED), and renews the lease every 20 seconds while working.",
          "Trace: worker A charges a customer, then crashes before marking the job succeeded. After 60 seconds the lease has expired, worker B claims the same job and sends the charge again with the same idempotency key, so the payment service returns the first result instead of charging twice. After 5 failed attempts the job becomes failed. Operators list jobs where state = 'running' and lease_until is old, or attempt >= 3. The submitter sees queued or running, never a false success.",
        ],
        "Mid-level": [
          "Sizing: 200 jobs a second with about 3 state changes each is 600 updates a second, well within one primary's 5,000. If jobs run 10 seconds on average, 2,000 are running, and renewals every 20 seconds add 100 updates a second. Claiming 10 jobs per query cuts claim queries from 200 to 20 a second. Data model: job(id, state, lease_owner, lease_gen, lease_until, attempt, next_run_at, idempotency_key).",
          "Fencing: lease_gen increases on every claim, and every completion update includes WHERE lease_gen = :mine, so a stale worker that wakes after its lease expired cannot mark the job succeeded or overwrite the retry's state. Retries trigger on lease expiry or an explicit failure, with next_run_at = now() + backoff of 10 seconds, 1 minute, then 10 minutes, and a limit of 5 attempts. When the downstream cannot deduplicate, a reconcile step asks it about the idempotency key before retrying. Operators watch the oldest runnable job age, expired leases and terminal failures.",
        ],
        Senior: [
          "Capacity: 50,000 jobs a second with 3 state changes each is 150,000 writes a second, above one database, so shard job by hash of id into 64 shards, 2,344 writes a second each. Jobs running 10 seconds on average mean 500,000 running, and renewals every 20 seconds are 25,000 a second, about 391 per shard, so each shard handles about 2,700 updates a second. Data model: job(shard, id, state, lease_gen, lease_until, attempt, next_run_at, idem_key).",
          "Regional failure during a tenfold spike: the spike is 500,000 jobs a second, which the surviving region cannot run, so admission control keeps running jobs, queues the rest durably, and returns 429 for new low-priority submissions. Job rows replicate to the other region with a lag of 2 seconds, so RPO is 2 seconds, about 1.3 million state changes at the spike rate: 1 million enqueue writes (2 seconds at 500,000 a second) plus up to 300,000 transitions from running jobs, which are capped at the normal 150,000 a second. Jobs claimed in that gap are rerun after lease expiry, so side effects must be idempotent. RTO is 5 minutes.",
          "Rollback signal: an oldest runnable job age above 2 minutes for 5 minutes, expired leases above 1 percent of running jobs, or any duplicate side effect found by the reconciler, pauses the failover region's workers and drains at half the concurrency. Operators identify stuck work with a view of running jobs whose lease_until is older than three lease periods, jobs at attempt 4 or more, and failed jobs grouped by error.",
        ],
      },
    },
  },
  oral: {
    "oral-webhook-delivery": {
      opening: {
        Junior: "A service accepts webhook events from partners and processes them later. When is it safe to answer 200 to the partner?",
        "Mid-level": "When can a producer safely acknowledge an accepted webhook?",
        Senior: "A receiver accepts 50,000 webhook events a second from many partners. When can it acknowledge, what must be durable by then, and what does the acknowledgement cost?",
      },
      answer: {
        Junior: [
          "Core idea: answer 200 only after the event is stored somewhere that survives a crash. If the server answers first and crashes before saving, the partner believes the event was received and will not resend it, so it is lost. Example: write the event to a database table with status received, commit, and then return 200. Processing happens later from that table.",
          "If the save fails, return 500, so the partner retries. Keep the acknowledgement fast, under a second, and do the slow work afterwards. Cost: one database write per event. The partner may send the same event twice, so store the event id and ignore a second copy.",
        ],
        "Mid-level": [
          "Core idea: acknowledge when the event is durably accepted, not when it is processed. Durable means committed to a database or a replicated log, with a quorum if the log is replicated. Processing then reads from that store and can retry on its own. Acknowledging after processing keeps the partner waiting, which causes timeouts and duplicate sends.",
          "Trade-off: acknowledging early shifts responsibility to you, so you need monitoring of the backlog and a dead-letter path. Acknowledging late is simpler to reason about but risks partner timeouts, and partners commonly allow only a few seconds. Choose durable accept: validate the signature and the schema, write once with a unique key on the event id, then return 200. Cost: one replicated write, around 5 to 10 ms.",
        ],
        Senior: [
          "Core idea: acknowledge after a replicated, durable append, and nothing else. At 50,000 events a second of 2 KB, that is 100 MB/s into a log. Write to a log with replication factor 3 across three zones and acknowledge when 2 of 3 have the event, which adds about 3 to 5 ms and survives the loss of one zone. Do the signature and schema checks before the write, since they are cheap, and everything else after.",
          "Cost and failure: 100 MB/s x 86,400 is 8.6 TB a day, so keeping 3 days is about 26 TB, and about 78 TB with replicas. If the log is unavailable, return 503 so the partner retries, never 200. Alert on append latency p99 above 50 ms and on the age of the acknowledged-but-unprocessed backlog. Validate by killing a zone during a load test: the acknowledged count must equal the stored count.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the partner sends event e-91, our server stores it and answers, but the answer is lost, so the partner times out and sends e-91 again. The consumer keeps a table of event ids already handled. When e-91 arrives the second time, the id is found, so it returns 200 again and does nothing else. Without the id check the order would be processed twice.",
        ],
        "Mid-level": [
          "Two plausible ways are a unique constraint on the event id, which rejects the second insert, and a check of a stored processed flag before handling. The unique constraint is safer because it holds under concurrent duplicates, while the flag check can race. I choose the unique key on (partner, event_id), return 200 for a duplicate, and keep ids for as long as the partner can retry, such as 7 days.",
        ],
        Senior: [
          "The assumption that matters most is that every partner sends a stable event id, the same on every retry. Evidence that would change my decision: the rate of partners whose retries carry a new id, found by comparing payload hashes with ids. For such partners I would deduplicate on a payload hash within a window. At 50,000 events a second, 7 days of 16-byte ids is 30 billion ids, 480 GB, so hold them in a partitioned key-value store with a TTL, not in memory.",
        ],
      },
    },
    "oral-booking-inventory": {
      opening: {
        Junior: "A theatre has one seat left and two buyers click at the same moment. What stops both from getting it?",
        "Mid-level": "What invariant prevents two buyers from taking the final seat?",
        Senior: "A sale has 100,000 buyers competing for 50,000 seats, with 20,000 attempts a second at the start. What invariant prevents overselling, and where is it enforced?",
      },
      answer: {
        Junior: [
          "Core idea: only one update may change the seat from free to held, and the database decides who wins. Statement: UPDATE seat SET state = 'held', holder = :buyer WHERE seat_no = 12 AND state = 'free'; The first update changes one row, and the second finds that the state is no longer free and changes zero rows. The loser is told the seat is gone.",
          "Checking first and updating after is not safe, because both buyers can read free before either writes. The check and the change must be one atomic step. Cost: one row-level update. Edge: a held seat that is never paid for must be freed after its time limit.",
        ],
        "Mid-level": [
          "Core idea: the invariant is that a seat has at most one owner at a time, enforced by an atomic compare-and-set on the seat row, UPDATE ... WHERE state = 'free' with a check of the affected row count, or by a unique constraint on (event_id, seat_no) in an allocation table. The application never decides ownership from a read. A version column makes each transition explicit.",
          "Alternatives: a row lock with SELECT ... FOR UPDATE works but holds a lock while the application thinks, and a distributed lock adds a failure mode. The compare-and-set is shorter and needs no lock outside the database. Failure: if the app crashes after the update, the hold expires and the seat returns. Test with 200 concurrent buyers for one seat and assert exactly one winner.",
        ],
        Senior: [
          "Core idea: the same single-row atomic transition, with each event's seats owned by one shard, so there is one writer for the invariant. 20,000 attempts a second is easy for a database when each is one indexed update of about 0.2 ms. The cost is hot rows. For 100,000 buyers and 50,000 seats, put a waiting room in front that admits 3,000 a second and lets each admitted buyer choose seats.",
          "Validate the invariant continuously: the count of sold seats per event never exceeds capacity, and no seat has two holders in the transition log. Run a load test with 100,000 simulated buyers and assert sold = 50,000 exactly. Under shard failover, a promoted replica must reject holds until it has caught up, so that replication lag cannot allow a second owner.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: Ana holds seat 12 until 10:05. Her payment succeeds at 10:06, and at 10:05:30 Ben took the seat. Ana's update to sold fails because the seat has a different holder now. The payment must be refunded, or Ana is offered a similar seat. If nobody took the seat, the late payment can still complete the sale.",
        ],
        "Mid-level": [
          "Two plausible policies are to refuse a late payment and refund it, and to honor it if the seat is still free. Refusing is simpler and predictable, while honoring recovers revenue and avoids angry customers. I choose to honor a late payment only when the seat is still free and unclaimed, using the same compare-and-set on the holder, and otherwise refund automatically, with the refund logged for reconciliation.",
        ],
        Senior: [
          "The assumption that matters most is how often payments arrive after expiry. Evidence that would change my decision: the share of confirmed payments that land after expiry, measured per sale, and the share whose seat was already resold. If 2 percent arrive late and half of those are resold, 1 percent of buyers get refunds, so I would announce it in the flow, or extend the hold to the payment provider's timeout, such as 7 minutes.",
        ],
      },
    },
    "oral-feed-fan-out": {
      opening: {
        Junior: "Users follow other users and see their posts in a feed. What is the difference between building each follower's feed when a post is written and building it when the feed is opened?",
        "Mid-level": "When is a feed cheaper to assemble on read?",
        Senior: "A social app has 200 million users, 500,000 feed reads a second and 5,000 posts a second. When do you push posts into followers' feeds, when do you pull on read, and what do you do about an author with 30 million followers?",
      },
      answer: {
        Junior: [
          "Core idea: fan-out on write copies a new post into every follower's stored feed at posting time, so reading is one fast lookup. Fan-out on read stores each post once and builds the feed at open time by collecting the latest posts of everyone the user follows. Example: an author with 200 followers writes one post. On write that is 200 inserts, and on read nothing happens until a follower opens the app.",
          "Writing is cheap when authors have few followers and users read often. Reading is cheaper when users follow many accounts and rarely open the feed, or when authors have millions of followers. The cost of fan-out on write grows with followers per post, and the cost of fan-out on read grows with accounts followed per open.",
        ],
        "Mid-level": [
          "Core idea: compare the work per post. Push costs one insert per follower. Pull costs one lookup of this author per follower per feed open, merged by time. An author with 1,000 followers who posts once a day costs 1,000 inserts with push. If those followers open the app twice a day, pull costs 2,000 lookups of that author. Push wins when followers open the feed more often than the author posts, and pull wins when followers rarely open it.",
          "Hybrid: push for ordinary authors and pull for authors above a follower threshold, such as 100,000, merging the two on read. The cost of a hybrid read is one stored-feed lookup plus lookups for the few celebrity accounts the user follows. Freshness: pushed posts appear within seconds of the queue, pulled posts at read time. Verify with write amplification and read latency p99.",
        ],
        Senior: [
          "Core idea: push for the ordinary majority, pull for celebrities, merged on read. 5,000 posts a second with an average of 200 followers is 1,000,000 inserts a second, which a sharded store can take. An author with 30 million followers would cause 30 million inserts per post, and at a drain rate of 1 million a second that is 30 seconds of the whole system's write capacity for one post, so such authors are excluded from push.",
          "Reading: 500,000 feed reads a second, each one a lookup of the stored feed plus a merge with the recent posts of the few celebrity accounts the user follows, cached per celebrity and refreshed every few seconds. Validate by tracking write amplification, the ratio of fan-out inserts to posts, and feed freshness p99. Set the celebrity threshold from data so that push work stays below, say, 70 percent of write capacity.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: an author with 10 million followers posts once. Pushing writes 10 million feed entries, which at 100,000 inserts a second takes 100 seconds and delays other posts. Pulling instead stores the post once, and each follower's feed fetches it when opened. So that author is treated differently from authors with 200 followers.",
        ],
        "Mid-level": [
          "Two plausible approaches are to push everything with throttled background fan-out, and to pull for the large author with a merge at read time. Throttled push still costs 10 million writes per post and shows the post late for most followers. Pull costs one extra lookup per feed open. I choose pull for authors above a threshold, because the extra lookup is cheap, and I keep their recent posts in a cache.",
        ],
        Senior: [
          "The assumption that matters most is that large authors are few. Evidence that would change my decision: the follower distribution, specifically how many authors exceed 100,000 followers and what share of feed reads include one. If a typical user follows 50 such authors, each read merges 50 lookups, so I would cache each celebrity's recent posts in memory with a 5-second TTL, which turns 50 lookups into 50 cache hits, and check read latency p99.",
        ],
      },
    },
    "oral-hot-keys": {
      opening: {
        Junior: "A cache cluster has 10 nodes and low average load, but one node is overloaded. What could cause that?",
        "Mid-level": "Why can a distributed cache overload even when total capacity looks healthy?",
        Senior: "A cache cluster of 100 nodes serves 2 million reads a second. One product page produces 300,000 reads a second for a single key. Why does that overload one node, and how do you fix it?",
      },
      answer: {
        Junior: [
          "Core idea: keys are spread over nodes by hashing, so each key lives on one node. If many requests ask for the same key, that node gets all of them while the others stay idle. Example: 10 nodes can each serve 10,000 reads a second, so total capacity is 100,000. One key getting 30,000 reads a second overloads its node, even if total traffic is only 40,000 and the cluster looks 40 percent busy.",
          "Total capacity only helps if load is spread evenly, and a hot key breaks that. Fixes include a small in-process cache in each app server for very hot keys, or keeping several copies of the hot key under different names so reads spread out. Look at per-node load, not just the cluster average.",
        ],
        "Mid-level": [
          "Core idea: capacity is per node and per key, not per cluster. A skewed key distribution, a celebrity item, or a poor hash such as a low-cardinality prefix puts most requests on one shard. Compare the maximum node load with the average, and list the top keys by request rate. Other causes: a node holding a larger share of keys after a topology change, or large values that exhaust the node's bandwidth.",
          "Fixes compared: replicate hot keys to N copies (key#0 to key#N-1) and read a random copy, which costs N writes per update, or add a short-lived local cache in each app server, which costs staleness equal to its TTL. For a key read 30,000 times a second, a 2-second local TTL across 20 app servers reduces cache reads to 20 / 2 = 10 a second. I choose local caching for read-heavy keys and replicas for keys that need freshness.",
        ],
        Senior: [
          "Core idea: 300,000 reads a second for one key is 15 percent of 2 million, and it all lands on one node, which may handle 20,000 to 50,000 reads a second. The other 99 nodes handle 1.7 million, about 17,000 each, so the cluster average looks healthy. Fix: detect hot keys at the client with a counter and serve them from a 1-second in-process cache on each of 400 app servers, which reduces the load on that node to 400 reads a second.",
          "Costs and safeguards: a 1-second local cache means a price or stock change shows up to a second late, which is fine for a product page but not for inventory checks, which bypass it. Add request coalescing, so concurrent misses for one key trigger one backend fetch, which prevents a stampede when the entry expires. Validate with a load test of 300,000 reads a second on one key, watching the node's CPU and p99 latency, and alert when a single key exceeds 5 percent of cluster reads.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: after a restart, many different keys miss at once, so the hit rate falls from 95 percent to 20 percent across all nodes and database load jumps for many keys. A hot key looks different: the hit rate stays high, but one key has far more requests than the rest and one node is overloaded. So look at the distribution of requests across keys and across nodes.",
        ],
        "Mid-level": [
          "Two plausible checks are the hit rate over time and the request count per key. A cold cache shows a hit rate that drops on every node and recovers gradually as keys refill. A hot key shows a stable hit rate and a node with most of the load, concentrated in a few keys. I check both, starting with the per-node load graph, because it separates the two cases within a minute.",
        ],
        Senior: [
          "The assumption that matters most is that the overload comes from skew and not from lost capacity. Evidence that would change my decision: the top 10 keys by request rate against the total, the hit rate per node, and the time since the last deploy or node restart. If the top key has more than 10 percent of reads, it is hot. If the hit rate fell on all nodes together after a restart, it is cold, so I would warm the cache gradually and limit the refill load on the database.",
        ],
      },
    },
    "oral-pagination": {
      opening: {
        Junior: "A feed shows 20 items per page, and the next page is requested with an offset. If new items arrive while a user scrolls, what goes wrong?",
        "Mid-level": "Why can offset pagination skip records in a changing feed?",
        Senior: "A feed API serves 100,000 requests a second over a 2-billion-row table where 5,000 new rows arrive every second. Why does offset pagination fail at depth and under change, and what do you use instead?",
      },
      answer: {
        Junior: [
          "Core idea: an offset counts rows from the top, and the top changes. Example: page 1 shows items 1 to 20, newest first. Then 5 new items arrive. Page 2 with offset 20 now starts at what used to be item 16, so items 16 to 20 appear twice. If items were deleted instead, some would be skipped.",
          "Cost: with large offsets the database must read and discard all the skipped rows, so page 1,000 reads 20,000 rows to return 20. A cursor, which says continue after this item, avoids both problems. The client sends the key of the last item it saw, and the next page starts right after it.",
        ],
        "Mid-level": [
          "Core idea: offset pagination identifies a page by position, and positions shift when rows are inserted or deleted ahead of the cursor. Rows inserted at the top duplicate items on the next page, and deleted rows skip items. Offset also costs O(offset) per request. Keyset pagination uses the last seen sort key: WHERE (created_at, id) < (:t, :id) ORDER BY created_at DESC, id DESC LIMIT 20.",
          "Trade-offs: keyset pagination cannot jump to page 50 directly, and it needs a unique, stable sort key and a matching index on (created_at, id). It is stable under inserts, since the next page starts after the last seen row. Rows edited so that their sort key changes can still move. Cost: an index range scan reading about 20 rows per request, not offset + 20.",
        ],
        Senior: [
          "Core idea: with 5,000 new rows a second, a user who scrolls for a minute sees 300,000 new rows ahead of their offset, so offset pagination would repeat whole pages. Use keyset cursors on an index (created_at DESC, id DESC), where each page reads about 20 index entries, so 100,000 requests a second is 2 million index entries a second, which a few nodes can serve. At offset 100,000 the offset version reads 100,020 rows per request.",
          "The cursor is opaque and signed, encoding the last created_at, the id and a snapshot time. Define consistency: items inserted after the first page was requested may or may not appear as the user scrolls, so state that the feed is eventually consistent and offer a refresh to the top. Validate with a test that inserts 5,000 rows a second while paging through the table and checks that no item present at the start is repeated or skipped.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: three posts share the timestamp 10:00:00. A cursor that stores only the time cannot say which of the three the page ended on, so the next page either repeats them or skips them. Add the unique id as a second part: the cursor is (10:00:00, id 57), and the next page starts after that exact pair.",
        ],
        "Mid-level": [
          "Two plausible cursors are timestamp plus unique id, and an opaque sequence number from a monotonically increasing column. The pair works with any index on (created_at, id) but depends on clocks being close. A sequence number is simpler and strictly ordered, but only if ordering by it matches the order users expect. I choose the pair for time-ordered feeds and a sequence for logs, and I sign the cursor.",
        ],
        Senior: [
          "The assumption that matters most is that the sort key never changes after the row is visible. Evidence that would change my decision: the rate of edits that change created_at or score, and the rate of ties on the key. If scores change often, as in a ranked feed, a cursor on score duplicates and skips rows, so I would page over a frozen snapshot of ids with an expiry of a few minutes, and report how many pages were requested after expiry.",
        ],
      },
    },
    "oral-backpressure": {
      opening: {
        Junior: "A worker takes messages from a queue and calls a payment API. The API becomes slow. What should the worker do?",
        "Mid-level": "How should a queue consumer react when its dependency slows down?",
        Senior: "A fleet of 500 workers consumes 100,000 messages a second from a queue and calls a dependency that slows from 20 ms to 2 seconds. How should it react, and how do you stop it from making the outage worse?",
      },
      answer: {
        Junior: [
          "Core idea: slow down instead of piling on. When the API is slow, reduce how many requests the worker has in flight, wait with growing pauses between retries, and leave messages in the queue instead of loading them all into memory. Example: a worker with 10 requests in flight drops to 2 when calls take longer than 1 second.",
          "Set a timeout on every call, so a slow API cannot hold a worker forever. Retry a limited number of times, then send the message to a dead-letter queue. The queue grows while the API is slow, which is acceptable and visible. When the API recovers, the workers speed up again.",
        ],
        "Mid-level": [
          "Core idea: bound concurrency and propagate backpressure. Use a fixed worker pool, a timeout per call, and a circuit breaker that opens after repeated failures, so the consumer stops calling a failing dependency and probes it periodically. Stop pulling from the queue when the pool is full, so the queue, not worker memory, holds the backlog.",
          "Comparison: retrying immediately multiplies load on a struggling dependency, while exponential backoff with jitter spreads it. Adaptive concurrency, which lowers the limit when latency rises, reacts faster than fixed limits. By Little's law, in-flight calls = rate x latency: at 1,000 calls a second and 20 ms that is 20 in flight, and at 2 seconds the same rate needs 2,000, so a fixed pool of 100 limits throughput to 50 a second.",
        ],
        Senior: [
          "Core idea: with 100,000 messages a second and 20 ms calls, in-flight calls are 100,000 x 0.02 = 2,000, about 4 per worker. At 2 seconds the same rate would need 200,000 in flight, 400 per worker, which would exhaust connections and memory and overload the dependency further. Cap in-flight calls at 8 per worker, 4,000 in all, so throughput falls to 4,000 / 2 = 2,000 messages a second and the queue absorbs the rest.",
          "The queue then grows by 98,000 messages a second, 5.9 million a minute. Decide the policy: with a retention budget of 100 million messages, you have about 17 minutes before it fills (100e6 / 98,000 = 1,020 seconds). Add a circuit breaker and shed low-priority messages. Alert on queue age and on in-flight saturation, and validate the design by injecting 2-second latency in a test and checking that the dependency's request rate falls.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the queue holds 10,000 messages and workers handle 500 a second, while 300 a second arrive. The queue shrinks by 200 a second, so it drains in 50 seconds. That is a burst. If 700 a second arrive, the queue grows by 200 a second and never drains. The signal is whether the queue is getting shorter or longer over time.",
        ],
        "Mid-level": [
          "Two plausible signals are queue depth and the age of the oldest message. Depth alone can mislead, since a deep queue that drains quickly is fine and a short queue of stuck messages is not. Age reflects the delay a user sees. I choose queue age together with the net drain rate, processing rate minus arrival rate, and alert when age keeps rising for a set period, such as 10 minutes.",
        ],
        Senior: [
          "The assumption that matters most is that the arrival rate is stable. Evidence that would change my decision: the arrival and processing rates over the last hour, giving the net drain rate, and the age of the oldest message against the delay allowed. If the net rate is negative by 98,000 a second, the backlog will not clear in time, so I would add consumers if the dependency allows, or shed load. If it is positive, I would wait.",
        ],
      },
    },
    "oral-regional-recovery": {
      opening: {
        Junior: "A service runs in region A with a copy in region B. What do you need to know before moving traffic to region B?",
        "Mid-level": "What determines whether a service can fail over safely?",
        Senior: "A payments service handles 30,000 writes a second in two regions, and region A fails. What determines whether you can fail over safely, and what are your recovery targets?",
      },
      answer: {
        Junior: [
          "Core idea: you need to know how recent the copy in region B is, how long the switch takes, and whether region B can handle the load. If the database copy is 5 seconds behind, up to 5 seconds of writes are missing. Example: the business accepts 5 minutes of lost data and 1 hour of downtime, so a 5-second lag and a 20-minute switch are fine.",
          "Check also that region B has the same configuration, secrets and capacity, and that someone has practiced the steps. Cost: a standby region that is idle still costs money. Without a practiced runbook, a failover that should take 20 minutes can take hours.",
        ],
        "Mid-level": [
          "Core idea: safety depends on four things: the recovery point objective, which sets how much data loss is acceptable and so the replication mode; the recovery time objective, which sets how much must be automated; capacity in the surviving region; and a single owner of writes, so there is never a split brain. Synchronous replication gives an RPO near zero at a latency cost, and asynchronous replication gives loss bounded by lag.",
          "Comparison: active-passive is simpler, with one writer region and a promoted standby, but the standby is cold for the first minutes. Active-active needs conflict handling. Choose active-passive for a service with account balances. Failure to plan for: the lag at failure time is higher than average, so alert on lag, not only on health. Recovery drill: every quarter, promote the standby in a test and measure the time.",
        ],
        Senior: [
          "Core idea: failover is safe when the loss is bounded, writes have one owner, and the survivor has capacity. Targets: RPO 5 seconds and RTO 15 minutes. 30,000 writes a second at 1 KB is 30 MB/s, and asynchronous replication with 5 seconds of lag loses up to 150,000 writes (30,000 x 5). For payments, accept that loss only if those writes can be recovered from the callers' retry logs or the payment provider's records.",
          "Capacity: the surviving region must carry 100 percent of the load, so if it normally carries 50 percent, it needs twice its normal capacity, or load shedding. Fence the failed primary with an epoch number, so it cannot accept writes when it returns. Validate with a quarterly game day that measures the actual RPO and RTO and compares them with the targets.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: region A failed with the last 5 seconds of writes not copied. After region B takes over, a customer's payment made in those 5 seconds is missing from B, but the payment provider shows it. Before allowing new writes, compare B's records with the provider's records for that window and add the missing payments, so the balance is right.",
        ],
        "Mid-level": [
          "Two plausible approaches are to allow writes immediately and reconcile later, and to hold writes until reconciliation is done. Allowing writes keeps the service up but risks new writes that depend on missing data, such as a refund of a payment that B does not know. Holding is safer for money. I choose to accept reads at once and writes after reconciling the lag window, which takes minutes, not hours.",
        ],
        Senior: [
          "The assumption that matters most is that the lag window can be identified exactly. Evidence that would change my decision: the last replicated log position in B against the last acknowledged position recorded by callers or the provider, and the count of writes in between. If the difference is 150,000 writes, I would reconcile by id against the provider's ledger before opening writes, and I would measure the reconciliation speed in a drill.",
        ],
      },
    },
    "oral-rate-limits": {
      opening: {
        Junior: "An API allows 100 requests per minute per user and runs on 5 servers. How can the servers enforce one shared limit?",
        "Mid-level": "Where would you enforce limits shared by multiple API servers?",
        Senior: "An API gateway fleet of 200 nodes serves 500,000 requests a second and enforces per-customer limits across 50,000 customers. Where do you enforce the limit, and what accuracy and availability do you accept?",
      },
      answer: {
        Junior: [
          "Core idea: each server needs to see the same count for a user, so keep the counter in a shared store such as Redis. On each request the server increments a key like user:42:minute:1031 with a 60-second expiry and rejects the request when the count is above 100. Example: five servers each get 30 requests from user 42, the counter reaches 150, and the last 50 are rejected.",
          "Counting per server alone would allow 5 x 100 = 500 requests a minute. The shared counter costs one network call per request, about 1 ms. Return 429 with a Retry-After header, so clients know when to try again.",
        ],
        "Mid-level": [
          "Core idea: enforce at the edge, in the gateway or in each API server, using a shared store for counts, because local counters over-admit by the number of servers. A token bucket with an atomic Lua script in Redis gives smooth limits: tokens refill at the allowed rate and a request takes one token. Alternatives: a fixed window, which allows double the limit at a boundary, and a sliding window log, which is exact but stores every request.",
          "Trade-offs: a central counter is accurate but adds latency and a dependency. A local approximation, where each server gets a share of the limit, such as 100 / 5 = 20 a minute, needs no network but wastes capacity when load is uneven. A hybrid reserves a batch of tokens from the shared store, say 10 at a time, which cuts calls by 10 times at the cost of up to 10 x servers of excess.",
        ],
        Senior: [
          "Core idea: at 500,000 requests a second, one call to a shared store per request is too much for one node, which handles about 100,000 operations a second. Use batched token leases: each gateway node asks the store for 100 tokens for a customer, so 500,000 / 100 = 5,000 store operations a second, spread over 8 shards by customer id. Accept an error of up to 100 tokens per node per customer, 200 x 100 = 20,000 requests over the limit in the worst case, small against a limit in the millions.",
          "Accuracy and availability: choose to fail open or fail closed per limit type. Abuse protection fails closed to local limits, and paid quotas fail open to a local estimate. Monitor the store's latency and the rate of leases per second. Validate by sending twice the limit from 20 nodes in a test and measuring the admitted count against the limit, which should be within 2 percent for large limits.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the Redis store used for counting goes down, so the servers cannot count. If they reject everything, the whole API is down. If they allow everything, a bad user can send 10,000 requests. A common compromise is to fall back to a local limit on each server, such as 20 a minute per user, until the store is back.",
        ],
        "Mid-level": [
          "Two plausible policies are fail open and fail closed. Fail open keeps the API available but removes protection, and fail closed protects backends but turns a counter outage into an API outage. I choose a local fallback limit per server, sized as the global limit divided by the server count, which keeps most users working and bounds abuse, and I alert when the fallback is active.",
        ],
        Senior: [
          "The assumption that matters most is that the limit exists to protect a downstream system and not for billing. Evidence that would change my decision: which downstream failed in the last incident and how much headroom it has. If it protects a database with twice the headroom, I would fail open with local limits totalling at most twice the quota, so each of the 200 nodes gets the quota times 2 divided by 200. If the limit is for billing, I would fail open and reconcile usage later from logs.",
        ],
      },
    },
    "oral-blob-storage": {
      opening: {
        Junior: "Users upload files up to 1 GB through a web app. How should the app handle the upload and later the download?",
        "Mid-level": "How should a service expose large user uploads?",
        Senior: "A service takes 500 uploads a minute of up to 5 GB each, averaging 200 MB, with 2 PB stored. How should it expose uploads and downloads, and where does the bandwidth go?",
      },
      answer: {
        Junior: [
          "Core idea: do not pass big files through the app server. The app creates a record with status pending, gives the browser a signed upload URL for the storage bucket, and the browser sends the file straight to storage. When the upload finishes, the app marks the record uploaded. Downloads work the same way, with a signed URL that expires in 10 minutes.",
          "This keeps the app server free for small requests: a 1 GB file at 50 MB/s would otherwise hold a connection for 20 seconds. Add a size limit and a content-type check in the signed URL policy. Cost: one metadata row and two small API calls per file.",
        ],
        "Mid-level": [
          "Core idea: separate metadata from bytes. A metadata table, file(id, owner, size, sha256, state, object_key), records state, and the object store holds the bytes. Uploads use resumable multipart uploads with signed URLs for each part, so a 5 GB upload can resume after a drop. The service verifies size and checksum on completion, then moves the state from pending to available.",
          "Failure modes: abandoned uploads leave parts in storage, so set a lifecycle rule to abort incomplete multipart uploads after 7 days. Download access is checked per request and a signed URL is short-lived, so a revoked user loses access within the URL's lifetime. Cost: storage plus egress, and a CDN for popular files to cut egress.",
        ],
        Senior: [
          "Core idea: uploads and downloads go straight to object storage through signed URLs, so the app tier carries only metadata. 500 uploads a minute is 8.3 a second at 200 MB, 1.67 GB/s, which is 13 Gbps, and 144 TB a day. Downloads at 10 per upload would be 16.7 GB/s, 133 Gbps, so put a CDN in front: at a 90 percent hit rate, origin egress is 1.67 GB/s.",
          "Integrity and cost: 2 PB growing by 144 TB a day is 7 percent a day if nothing expires, so lifecycle rules are needed: move files untouched for 30 days to a colder tier and delete abandoned uploads. A reconciler lists the bucket weekly and compares it with the metadata table, so orphans are found. Validate by uploading with a checksum, killing the connection at 50 percent, resuming, and verifying the final sha256.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the file lands in the bucket, but the database is down, so no row records it. The user sees an error and retries, and a second copy is uploaded. The first copy is an orphan that nobody can reach and that still costs money. To avoid this, create the pending row first, then upload, then mark it, and delete pending rows with no upload after a day.",
        ],
        "Mid-level": [
          "Two plausible orders are metadata first and then storage, and storage first and then metadata. Metadata first leaves pending rows without files, which are easy to find and expire. Storage first leaves orphan objects, which are harder to find. I choose metadata first with a pending state, and a reconciler that lists objects with no row and rows with no object, so both kinds of leftovers are cleaned up.",
        ],
        Senior: [
          "The assumption that matters most is that every object key is derived from the metadata id, so ownership can always be checked. Evidence that would change my decision: the orphan rate found by the weekly bucket listing, as a share of stored bytes. If orphans exceed 0.1 percent of 2 PB, which is 2 TB, I would shorten the pending expiry and alert, and if they are zero I would reduce the reconciliation frequency to save listing costs.",
        ],
      },
    },
    "oral-search-indexing": {
      opening: {
        Junior: "A site updates a search index after users edit posts. How fresh should the index be, and how do you decide?",
        "Mid-level": "How fresh must a search index be after an edit?",
        Senior: "A search index of 3 billion documents receives 20,000 edits a second. How do you decide how fresh it must be, and how do you keep deletes and updates correct under reordering?",
      },
      answer: {
        Junior: [
          "Core idea: freshness is a product requirement. Ask what a user expects: after editing a post, should they find the new text in one second or in five minutes? Example: for a shop's product title, a delay of 1 minute is fine, but a removed listing should disappear fast. Pick different delays for different kinds of changes.",
          "Typical design: the app writes the change to the database, and a worker reads the change and updates the index a few seconds later. A faster index costs more, because updates are made in smaller batches. Measure the delay with a test document, comparing its edit time with the time it becomes searchable.",
        ],
        "Mid-level": [
          "Core idea: define a freshness target per change type and measure it. For example, 95 percent of edits searchable within 10 seconds and deletes within 5 seconds. The pipeline is a database change log, a queue, an indexer and a search index with a refresh interval, and each stage adds delay. Search engines make documents searchable after a refresh, commonly every 1 second.",
          "Trade-off: a shorter refresh interval and smaller batches give fresher results but more index load and more small segments to merge. A longer interval with bulk updates improves throughput. Choose by target: 10 seconds for edits is cheap, and sub-second needs more indexing capacity. Measure freshness lag as now minus the commit time of the newest indexed change.",
        ],
        Senior: [
          "Core idea: 20,000 edits a second at 5 KB each is 100 MB/s of indexing input. Over 100 shards, each shard gets 200 documents a second, and a batch every 500 ms carries about 100 documents. With a refresh interval of 1 second, the searchable lag is about 2 seconds at the 95th percentile, which meets a 10-second edit target with margin. Deletes use the same path with priority.",
          "Correctness: each change carries a version from the source, such as the database log position, and the index accepts a write only if its version is higher than the stored version, so a delayed older update cannot overwrite a newer one. Deletes are written as tombstones with a version and kept for at least the maximum delay, say 1 day. Validate by comparing counts and checksums between the database and the index per shard every hour, and alert on lag above 30 seconds.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: a post is edited at 10:00 and then deleted at 10:01. Because of a queue delay, the indexer handles the delete first and removes the post, and then handles the old edit and adds it back. The deleted post is searchable again. Giving each change a version number and ignoring older ones, or keeping a delete marker, stops this.",
        ],
        "Mid-level": [
          "Two plausible fixes are versioned writes and tombstones. A version check, accepting a write only if its version is newer, handles updates in any order. A tombstone, a stored delete marker with a version, stops an older update from re-adding the document, and it must be kept longer than the maximum delay. I choose both, because a version alone cannot reject an update for a document that no longer exists.",
        ],
        Senior: [
          "The assumption that matters most is that the maximum reordering delay is bounded. Evidence that would change my decision: the observed distribution of queue delay and retry delay, specifically the maximum age of a message in the dead-letter queue. If a replay of old messages can arrive after 7 days, tombstones must live longer than 7 days, or the replay must be filtered by version against the source of truth.",
        ],
      },
    },
    "oral-capacity-planning": {
      opening: {
        Junior: "A service handles 2 million write requests a day. How do you work out how many writes per second it must handle?",
        "Mid-level": "Which traffic number determines peak write capacity?",
        Senior: "A service handles 800 million writes a day, the peak hour carries 12 percent of the traffic, and a campaign can double it. How do you size write capacity and the queue in front of it?",
      },
      answer: {
        Junior: [
          "Core idea: size for the peak, not the average. 2 million a day is 2,000,000 / 86,400 = 23 writes a second on average. Traffic is not flat. If the busiest hour carries 10 percent of the day, that is 200,000 writes in 3,600 seconds, 56 a second. Then add headroom, for example 2x, so plan for about 110 writes a second.",
          "The peak number decides how many servers and how large a database you need. Measure it from real logs per minute when possible. Edges: a promotion or a retry storm can raise the peak, so check the busiest minute, not only the busiest hour.",
        ],
        "Mid-level": [
          "Core idea: peak write rate = daily writes x peak-hour share / 3,600, times a burst factor for the busiest minute within that hour. Take 100 million writes a day. A peak hour with 10 percent is 10 million, 2,778 a second. If the busiest minute is 1.5 times the hour average, plan for 4,167 a second, and add 30 percent headroom for about 5,400 a second.",
          "Also size the dependencies: each write may cause 3 database operations and one index update, so the database sees 4 x 5,400 = 21,600 operations a second. Compare that with the measured node capacity, for example 8,000 operations a second, which gives 3 nodes. The average rate of 1,157 a second would mislead by a factor of 4.7. Verify with a load test at 120 percent of the planned peak.",
        ],
        Senior: [
          "Core idea: 800 million writes a day with 12 percent in the peak hour is 96 million, 26,667 a second. A campaign that doubles traffic gives 53,333 a second. Plan the database for about 55,000 writes a second plus headroom, and put a queue in front so a burst above the sustained rate is absorbed. If one node sustains 10,000 writes a second, you need 6 shards at about 9,000 each, not counting replicas.",
          "Queue sizing: if a 10-minute burst runs at 80,000 a second against a sustained capacity of 54,000, the backlog grows by 26,000 a second, 15.6 million messages after 600 seconds. After the burst, with arrivals back at 27,000 a second, spare capacity is 27,000, so the backlog drains in 15.6e6 / 27,000 = 578 seconds, about 10 minutes. Validate with a replay of the biggest past day at twice its rate, and alert on queue age above the product's delay budget.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: workers handle 100 messages a second and 80 arrive normally, so spare capacity is 20 a second. A burst adds 6,000 extra messages. They drain at 20 a second, which takes 300 seconds, 5 minutes. If the burst were 12,000 messages, the drain time doubles to 10 minutes. Drain time is backlog divided by spare capacity.",
        ],
        "Mid-level": [
          "Two plausible responses are adding consumers and accepting the delay. With 20 spare messages a second, a backlog of 6,000 takes 300 seconds. Doubling consumers to 200 a second leaves 120 spare, and the backlog drains in 50 seconds, but only if the downstream system can take the extra load. I choose to scale consumers when queue age passes the target and the downstream has headroom, and accept the delay otherwise.",
        ],
        Senior: [
          "The assumption that matters most is that spare capacity stays constant while the backlog drains. Evidence that would change my decision: the sustained arrival rate after the burst, which can stay elevated for hours after a campaign, and the downstream's headroom. If arrivals stay at 90 percent of capacity, spare capacity is 5,400 a second and a 15.6 million backlog takes 2,889 seconds, 48 minutes, so I would add capacity before the campaign, not during it.",
        ],
      },
    },
    "oral-schema-migrations": {
      opening: {
        Junior: "A service has two versions running during a deploy, and you want to rename a column. What goes wrong if you just rename it?",
        "Mid-level": "How would two service versions share a changing schema?",
        Senior: "A table with 3 billion rows serves 20,000 writes a second from 400 service instances, and you must change a column's type without downtime. How do you sequence the migration and prove each step?",
      },
      answer: {
        Junior: [
          "Core idea: during a deploy, the old version and the new version run at the same time against one database. If you rename the column name to full_name, the old version fails at once, because name is gone. Example: 10 old instances still run when the new schema is applied, and every query that mentions name returns an error.",
          "The safe way is steps: add the new column full_name, deploy code that writes both, copy the old data, switch reads to full_name, and only later remove name. Each step is compatible with the version before and after it. Cost: more deploys, but no downtime.",
        ],
        "Mid-level": [
          "Core idea: expand and contract. Expand: add the new column as nullable, with no default rewrite. Migrate: deploy code that writes both columns and reads the new one with a fallback to the old, and backfill old rows in batches of 10,000 with pauses. Contract: after all instances run the new code and the backfill is verified, stop writing the old column, then drop it in a later release.",
          "Compatibility rule: every schema state must work for the code version before and after it. Dual writes keep the columns equal, so a rollback to the old code still works. Check with a query for rows where the columns differ, which must return zero before reads are switched. A backfill of 100 million rows at 5,000 rows a second takes 20,000 seconds, about 5.6 hours, so run it in the background.",
        ],
        Senior: [
          "Core idea: an expand-contract sequence with gates. Add a new column of the new type, with no rewrite and no long lock. Deploy dual-write code to all 400 instances and confirm the version from instance metrics. Backfill 3 billion rows in batches of 5,000 by primary key range, throttled to 20 percent of write capacity: at 4,000 rows a second in total that would take 750,000 seconds, about 8.7 days, so I would accept that duration, split as 5 parallel streams of 800 rows a second each, rather than raise the throttle.",
          "Proof at each gate: before switching reads, count mismatched rows with a sampled query, 1 percent of the key range at a time, and require zero, then require zero in a full scan during low traffic. Watch lock wait time, replication lag and write latency during the backfill, and stop automatically if lag exceeds 10 seconds. Rollback: until the contract step, flip reads back to the old column with a flag. The drop of the old column is a separate release after 2 weeks of clean metrics.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: you added full_name and now all code reads and writes only full_name. Before dropping name, check that no running instance and no job still mentions name. Check the query logs for the column for a week. If nothing uses it, rename it to name_unused first, and drop it a week later if nobody complains.",
        ],
        "Mid-level": [
          "Two plausible gates are time and evidence. Waiting a fixed period such as 2 weeks covers monthly jobs only partly, while evidence from query statistics and code search shows whether anything still reads the column. I choose both: confirm zero reads from the database statistics or logs, search the repositories, and wait one full cycle of the longest scheduled job, such as the monthly report, before dropping.",
        ],
        Senior: [
          "The assumption that matters most is that every reader of the column is known. Evidence that would change my decision: query logs or pg_stat_statements showing any statement that references the column, including analytics tools and ad hoc users, over at least one full business cycle. If an unknown reader appears, I would keep the column and add a view that exposes the old name, and I would drop it only after the owner has migrated.",
        ],
      },
    },
  },
};
