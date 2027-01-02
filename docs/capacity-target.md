# Capacity target: 3 million accounts / 5,000 active sessions

Status: engineering target, not a production capacity certification.

The account count describes stored data. Active sessions describe workload. They
must be tested independently and together on the intended deployment. Local tests
use disposable PostgreSQL/Redis containers and two API replicas; they cannot
certify hosting capacity.

## 1 January 2027 local worker comparison (M15.5)

Two API replicas shared an eight-logical-CPU, 16 GB workstation with PostgreSQL, Redis and the load generator. The database contained one million background accounts and one million background messages. Each run included 1,000 active sessions, a 30-second warm-up, a 90-second ramp and a 90-second hold. Only the 32-worker run below set an explicit queue limit during this comparison.

| Workers per replica | Total requests | Errors | Hold errors / requests | Overall p95 | Generator lag p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 120 | 62,149 | 8,868 | 5,492 / 40,015 | 2,781 ms | 1,235 ms |
| 64 | 61,318 | 21 | 1 / 38,253 | 2,312 ms | 62 ms |
| 32 | 59,386 | 34 | 0 / 37,219 | 2,453 ms | 78 ms |

All three runs missed the 1,500 ms p95 limit. The 64-worker run had the fewest errors and best p95 of these three. These are individual local measurements. Host saturation and generator lag limit comparisons. Do not infer a production user limit from them. Keep M15.5 open until a separate load generator and representative infrastructure pass the full thresholds.

The new defaults limit each replica to 64 request workers and 1,024 queued Tomcat tasks. The queue limit prevents unrestricted backlog growth. Keep both request latency and rejections under observation. Database pool sizes are independent. Check total database connections across replicas before increasing concurrency.

To repeat locally, package the backend and install the dependencies in `testing/capacity-requirements.txt`. With Docker, Java, OpenSSL and Python available, run from the repository root:

```sh
python infrastructure/capacity_sessions.py backend/spring-boot-app/target/myaaptha-service-0.1.0.jar --records 1000000 --sessions 1000 --ramp 90 --hold 90 --replicas 2 --heap 512 --workers 64 --queue-capacity 1024
```

The runner records the JAR hash and explicit thread overrides in `result.json`. An empty overrides map uses the packaged configuration when there are no other Spring overrides. Compare the checks in `async-summary.json` and host utilization in `resources.json`. Never publish session fixtures.

### Packaged configuration acceptance

The final local run used the backend from commit 8b459bc with 64 workers and a 1,024-task queue, without thread overrides. It failed overall. The error rate was 0.57% (263 of 46,231 requests), including 2 errors among 31,646 hold requests. Incoming-call checks had 55 errors among 15,647 requests. Overall p95 was 3,953 ms and hold p95 was 3,015 ms. Throughput and cycle timing also missed their thresholds. Generator lag p95 reached 1,578 ms against a 100 ms limit. Total request counts varied because each synthetic user waits for responses.

The previous comparison on the same host with shared circle locks had 4,036 errors among 63,365 requests and a 2,141 ms p95. Fewer errors came with higher observed latency and fewer completed requests. Repeat with independent load generation before inferring production capacity. Do not run this workload against the live beta.

Local run directory identifier is 20270101-222008. The tested local JAR SHA-256 was 2d5ffc64331a92563e172e50140137c601c2d9c50bf5129415bc169a473bc87f.

## Changes

- Circle directories batch user/profile reads (500 IDs per batch), keep each
  owner's contact names separate, and batch member/admin collection loading.
  Owner/member visibility uses indexed UNION branches without duplicate circles.
- Mobile checks incoming calls every five seconds and summaries every fifteen
  seconds. Open-chat refresh remains independent. Nominal background requests
  fall from 25 to 7 per fifteen seconds; this is arithmetic, not a benchmark.
- Web heartbeats run every fifteen seconds; presence is read only for open
  conversations. Timeline refresh uses visibility-aware polling every two minutes.
- The disposable database harness accepts three million synthetic accounts.
- `testing/k6/concurrent-sessions.js` requires one unique fixture account per VU,
  refreshes sessions throughout a soak, and fails on slow polling cycles as well
  as HTTP errors and latency. It exercises reads, presence writes and refresh;
  message creation, uploads, AI inference and call media need separate workloads.

## Reproducible local checks

With Java 21, Docker, OpenSSL and keytool on PATH, after packaging the API:

```powershell
python infrastructure/validate_scaling.py backend/spring-boot-app/target/myaaptha-service-0.1.0.jar --records 3000000 --load --rate 50 --duration 2m --warmup 30s
python infrastructure/validate_scaling.py backend/spring-boot-app/target/myaaptha-service-0.1.0.jar --records 3000000 --load --workload sessions --sessions 19 --ramp 30s --duration 2m
```

The local harness intentionally limits active fixtures to 100. Each receives
2,000 historical messages; all share one test circle. It deletes token fixtures
and disposable containers on exit and does not modify preview or external data.
Local rows use short uniform messages and disabled background accounts, not full
production profiles, encrypted-content sizes or varied contact graphs.
Reports appear under `.tools/scaling`; preserve reports before a subsequent run.
A failed acceptance gate is a failure even when average latency looks good.

## Staging acceptance

Use an isolated production-shaped staging environment with at least 3 million
accounts, representative profile/contact/relationship distributions, realistic
circle sizes and retention-sized message tables. Provision at least 5,000 distinct
synthetic accounts with `id`, `token`, `refreshToken`, `otherId`, `circleId` in a
private JSON file. Peers and circles must be accessible to each account. Do not
reuse tokens across load generators or commit the file.

Run the session script with `VUS=5000`, `RAMP=10m`, `DURATION=30m`, then repeat
with `DURATION=2h`. Set `ORIGINS` to staging and `ACCOUNTS_FILE` to the private
fixture. Defaults target local disposable replicas. Production auth limits apply:
provision distributed generator egress or an explicitly approved staging-only
allowlist; do not disable production protections to obtain a pass. Include real
shared-IP/mobile-carrier login and refresh bursts in the deployment review, since
current authentication budgets are per IP.

The baseline model offers approximately 2,820 requests/second at 5,000 sessions:
5-second incoming-call checks, four summary requests every fifteen seconds,
20% of sessions reading two histories every five seconds, and directory reads
once a minute. This is a model, not exact browser replay: open web chats poll more
frequently. Add measured web/mobile mix, message sends, fan-out, searches, uploads,
AI concurrency and call signalling/media before launch acceptance.

Gates: HTTP failures below 1%, p95 below 1,500ms, checks above 99%, and fewer than
1% cycles exceeding five seconds. Also run fixed-arrival tests with zero dropped
iterations, record achieved request rate and completed active VUs, and inspect
per-endpoint latency. Passing aggregate thresholds alone is insufficient.

Monitor database CPU/IO, query plans and locks; connection-pool waits; Redis
latency/evictions; API CPU/heap/GC; queues; storage/CDN traffic; generator CPU and
network. Exercise rolling deploy, one-replica loss, Redis/database failover and
backup restoration under load. Record host sizes, region, dataset, commit and
configuration with results.

## Hosting preparation

Use multiple stateless API/web replicas behind TLS/load balancing, managed HA
PostgreSQL and Redis, private object storage/CDN, and separately bounded AI jobs.
The release renderer already checks database connection budgets, including one
rolling-update surge replica: `(maximum replicas + 1) * pool size + reserve`.
Its default 10 replicas, 20 connections each and 40 reserved requires 260 database
connections; these defaults do not prove throughput or prescribe server size.
Select resource sizes from measured saturation and leave headroom for failure and
traffic spikes. Confirm monitoring, alerting, secrets, provider credentials,
restore procedures and operating costs before public launch.

## Verification on 27-28 September 2026

- Backend package: 126 tests, zero failures/errors, one skipped. The earlier
  prolonged run had one HTTP 401 authentication failure; the complete
  rerun passed without changing authentication or weakening test assertions.
- Web production build passed; all 11 unit tests passed.
- Flutter analysis reported no issues; all 24 tests passed. Android debug APK
  built and archive integrity verified (existing Kotlin/Android SDK warnings remain).
- Desktop and mobile-web messaging integration tests both passed. Web, API and
  AI readiness endpoints returned HTTP 200 after restoring the local preview.
- First three-million-account run: pagination, user isolation and shared rate
  limits passed across two replicas with 3,040,000 direct messages. Session load
  FAILED: 19 peak VUs, 1,777 requests, 9 timeouts (0.506%), p95 75.7ms, and
  9/631 cycles exceeding five seconds (1.426%, above the 1% gate). The low
  response-time percentile does not cancel the timeout/cycle failure. API logs
  contain multi-hour clock gaps and closed-connection warnings preceding load.
  Cause of each timeout is not established. Raw evidence is preserved under
  `.tools/capacity-first-run`.
- Warmed rerun: local acceptance thresholds PASSED, with the same dataset and
  19 peak simultaneous accounts. Thirty-second warm-up excluded from acceptance;
  30-second ramp, two-minute hold and one-minute ramp-down. There were 1,812
  requests (8.56/second including ramps), 636 completed cycles and zero interrupted
  iterations. HTTP p95 was 46.7ms; 3 requests timed out (0.166%) and 3/636 cycles
  exceeded five seconds (0.472%). All three timeouts were incoming-call reads
  across the two replicas; their cause remains unresolved. Because timeouts
  recurred in the clean run, they cannot all be attributed to host suspension. This is not a zero-error
  result or a 5,000-session certification. Evidence: `.tools/capacity-warmed-run`.
  Both API replicas used a 384MiB Java heap and shared disposable local Docker
  PostgreSQL 17 / Redis 7 with TLS. No media, AI inference or message-send capacity
  claim follows from this measurement.
- A subsequent local run reached 5,000 active users but failed acceptance, with
  both server overload and load-generator saturation. See the newer
  [5,000-user verification](capacity-5000-verification.md) for measurements and
  follow-up changes. No production-hosting capacity certification is claimed.
