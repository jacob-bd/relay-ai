# Relay stability pass

The branch `codex/stability-20261227` starts at `376a800` on macOS arm64, Node 24.22.0. The original checkout and installed commands stay untouched. Work runs in a separate worktree with its own clean install. Tests and measurements use a temporary home, fake credentials, random loopback ports, and an OS sandbox that blocks external connections and the native keyring. Only the requested read-only Antigravity reviews use the signed-in CLI outside that sandbox.

## Progress

- The initial typecheck passed. Three tests expected the installed Antigravity IDE to have a profile even in an empty home. Creating an empty temporary `Library/Application Support/Antigravity IDE/User` directory satisfied that fixture. No test or assertion was changed. A full rerun passed typecheck, 3,511 tests with three existing skips (45.60 s), CLI build and Core build. The build reproduced tracked dist exactly.
- All five area audits and five isolated worker branches below are integrated. No Codex worker is currently editing files. Gemini is reviewing the cancellation and state changes. Next are conversation memory, stream integrity and repeat measurements. Measurements run alone.

## Measurement protocol

Run the commands at the top of [scripts/bench-relay.ts](scripts/bench-relay.ts) from the worktree. Use five fresh processes in timing mode and three in stress mode. Run the compiled CLI from the same revision as the benchmarked sources. The harness uses the actual HTTP routes and SDK against one local Chat Completions mock. Each route first sends its own payload. The direct control replays the exact upstream JSON from that request. Measured batches alternate control-first and Relay-first, with equal warmup. Timings start before fetch and stop at the first text marker and at body EOF. A status event alone cannot satisfy either check. A terminal event and the expected amount of output are required. No network latency or model thinking time is simulated.

Each table cell shows the median across runs with the minimum and maximum in brackets. Added time in milliseconds is the difference between the Relay and direct percentiles in each run. At concurrency 10 or 50 it includes contention on the same event loop as the mock and clients. CPU is process user plus system time per request minus the direct control. This measures relative local capacity, not provider latency. For 512 three-character deltas, throughput is thousands of output chunks per second, including initial request cost. Startup measures a new Node process running the built CLI with `--version`, one warmup plus 20 launches per run.

The short workload emits 12 deltas with 64, 120 and 300 requests per trial at 1, 10 and 50 concurrent streams. Large requests use 80 history messages, 96 tools and a 256 KiB tool result (32 samples). The throughput row uses 12 streams of 512 deltas. API uses SDK translation. Raw uses the same server's direct forwarding path. Gemini and AGY use the local Gemini proxy and Cloud Code gateway with the same mock model.

### Starting measurements at 376a800

| Route | Workload | First p50 | First p95 | Total p50 | Total p95 | CPU ms | Relay k/s | Direct k/s |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| cli | version |  |  | 180.80 [180.39, 181.53] | 183.36 [182.09, 184.11] |  |  |  |
| codex | 1 | 0.94 [0.92, 0.94] | 1.61 [1.35, 1.66] | 0.95 [0.94, 0.96] | 1.59 [1.47, 1.69] | 1.69 [1.57, 1.83] |  |  |
| codex | 10 | 7.37 [7.11, 7.63] | 10.03 [8.34, 14.23] | 7.37 [7.11, 7.63] | 10.03 [8.34, 14.23] | 1.19 [1.15, 1.41] |  |  |
| codex | 50 | 29.66 [29.28, 30.50] | 34.04 [33.41, 34.89] | 29.66 [29.28, 30.50] | 34.04 [33.42, 34.89] | 1.12 [1.11, 1.14] |  |  |
| codex | large | 1.98 [1.96, 2.11] | 3.23 [2.93, 3.70] | 2.01 [1.96, 2.10] | 3.23 [2.93, 3.69] | 3.97 [3.67, 4.17] |  |  |
| codex | chunks | 1.07 [1.01, 1.08] | 1.14 [1.08, 2.23] | 11.01 [10.37, 11.15] | 11.89 [11.24, 12.22] | 13.73 [13.25, 14.03] | 43.1 [42.6, 44.1] | 574.7 [562.6, 586.1] |
| claude | 1 | 0.57 [0.55, 0.59] | 0.65 [0.58, 0.81] | 0.58 [0.56, 0.60] | 0.70 [0.59, 0.81] | 0.83 [0.77, 0.89] |  |  |
| claude | 10 | 5.08 [4.68, 5.14] | 6.67 [6.14, 7.32] | 5.08 [4.68, 5.14] | 6.68 [6.30, 7.32] | 0.75 [0.73, 0.78] |  |  |
| claude | 50 | 23.99 [23.07, 27.64] | 26.86 [26.53, 27.79] | 23.99 [23.07, 27.64] | 26.86 [26.53, 27.79] | 0.77 [0.76, 0.78] |  |  |
| claude | large | 1.80 [1.76, 1.84] | 2.90 [2.04, 3.57] | 1.82 [1.76, 1.85] | 2.89 [2.03, 3.57] | 3.25 [3.02, 3.70] |  |  |
| claude | chunks | 0.89 [0.87, 0.92] | 1.00 [0.95, 1.21] | 8.73 [8.53, 9.14] | 9.54 [9.01, 9.60] | 9.85 [9.53, 10.16] | 52.6 [50.9, 53.4] | 606.9 [592.4, 615.3] |
| api | 1 | 0.40 [0.39, 0.41] | 0.45 [0.42, 0.47] | 0.40 [0.38, 0.41] | 0.44 [0.41, 0.47] | 0.49 [0.36, 0.57] |  |  |
| api | 10 | 3.31 [3.11, 3.35] | 5.05 [4.63, 5.34] | 3.31 [3.11, 3.35] | 5.05 [4.63, 5.34] | 0.52 [0.50, 0.56] |  |  |
| api | 50 | 18.59 [18.14, 18.97] | 19.27 [16.42, 20.75] | 18.59 [18.14, 18.97] | 19.27 [16.42, 20.75] | 0.57 [0.51, 0.59] |  |  |
| api | large | 1.33 [1.32, 1.33] | 2.39 [1.07, 2.51] | 1.33 [1.31, 1.34] | 2.39 [1.07, 2.51] | 2.72 [1.84, 2.86] |  |  |
| api | chunks | 0.41 [0.40, 0.45] | 0.63 [0.57, 0.81] | 5.72 [5.65, 5.89] | 6.25 [5.97, 6.55] | 7.01 [6.79, 7.73] | 79.6 [78.3, 80.1] | 851.5 [799.9, 937.5] |
| raw | 1 | 0.10 [0.09, 0.10] | 0.11 [0.10, 0.13] | 0.09 [0.08, 0.09] | 0.10 [0.09, 0.12] | 0.20 [0.00, 0.26] |  |  |
| raw | 10 | 0.68 [0.65, 0.68] | 0.71 [-0.87, 0.75] | 0.68 [0.65, 0.68] | 0.71 [-0.87, 0.74] | 0.07 [0.01, 0.12] |  |  |
| raw | 50 | 3.25 [3.03, 3.41] | 6.86 [0.09, 7.12] | 3.25 [3.03, 3.41] | 6.86 [0.09, 7.12] | 0.15 [0.05, 0.21] |  |  |
| raw | large | 0.63 [0.62, 0.64] | 1.28 [0.92, 3.72] | 0.62 [0.62, 0.63] | 1.28 [0.92, 3.72] | 1.70 [0.68, 2.00] |  |  |
| raw | chunks | 0.09 [0.09, 0.10] | 0.11 [0.09, 0.45] | 0.38 [0.36, 0.39] | 0.31 [0.23, 4.97] | 0.43 [0.41, 2.75] | 558.6 [338.0, 577.2] | 950.8 [900.6, 965.0] |
| gemini | 1 | 0.45 [0.45, 0.46] | 0.52 [0.50, 0.55] | 0.44 [0.44, 0.45] | 0.51 [0.50, 0.55] | 0.64 [0.60, 0.76] |  |  |
| gemini | 10 | 3.33 [3.19, 3.47] | 5.15 [5.02, 5.70] | 3.33 [3.19, 3.47] | 5.15 [5.02, 5.70] | 0.57 [0.52, 0.59] |  |  |
| gemini | 50 | 19.00 [17.68, 19.13] | 18.35 [18.18, 20.08] | 19.00 [17.68, 19.13] | 18.35 [18.18, 20.08] | 0.55 [0.54, 0.58] |  |  |
| gemini | large | 1.93 [1.91, 1.98] | 3.94 [3.01, 4.12] | 1.92 [1.90, 1.97] | 3.94 [3.01, 4.11] | 3.79 [3.52, 3.92] |  |  |
| gemini | chunks | 0.44 [0.42, 0.45] | 0.56 [0.44, 0.78] | 5.96 [5.68, 5.97] | 6.69 [6.15, 7.10] | 7.40 [6.83, 7.88] | 78.1 [75.9, 79.1] | 885.9 [838.1, 926.2] |
| agy | 1 | 0.41 [0.41, 0.41] | 0.45 [0.43, 0.52] | 0.40 [0.40, 0.41] | 0.43 [0.42, 0.51] | 0.53 [0.38, 0.55] |  |  |
| agy | 10 | 3.54 [3.44, 3.99] | 5.65 [4.88, 10.05] | 3.54 [3.44, 3.99] | 5.65 [4.88, 10.05] | 1.06 [1.01, 1.14] |  |  |
| agy | 50 | 18.01 [17.43, 18.64] | 18.71 [18.19, 19.44] | 18.01 [17.43, 18.64] | 18.71 [18.19, 19.44] | 0.49 [0.44, 0.53] |  |  |
| agy | large | 1.51 [1.50, 1.54] | 2.44 [1.52, 3.17] | 1.50 [1.49, 1.53] | 2.44 [1.52, 3.17] | 2.80 [2.51, 3.39] |  |  |
| agy | chunks | 0.44 [0.43, 0.45] | 0.53 [0.47, 0.58] | 6.08 [5.72, 6.21] | 6.52 [6.23, 6.88] | 7.09 [6.94, 7.17] | 77.3 [76.1, 78.3] | 919.7 [857.1, 935.2] |

In each of three stress runs, 3,600 short requests used distinct conversation IDs at concurrency ten. At 600-request checkpoints the median heap after two forced collections was 45.5, 47.7, 49.3, 50.4, 51.6 and 53.3 MiB (final range 53.3 to 53.8). Resident memory rose from 377.6 to 412.0 MiB (final range 411.8 to 413.3). Active TCP sockets stayed at 64 to 65. Of 120 clients that disconnected after text per run, only Gemini's 20 upstreams closed within 150 ms. The mock ended the other 100 at its 500 ms safety deadline. No crash or unhandled error. After shutdown there were 20 to 60 transient TCP handles and zero after 5.5 seconds. A persistent socket leak is not established by that transient count.

## Ranked findings

Locations refer to the baseline. Each is a lead until the log records proof. Risk describes changing the behavior. All five Codex area audits have returned. The first Gemini review and the two plan challenges are pending. The catalog worker is finished. Next, run the complete suite and review the first group, then verify cancellations across routes.

| Priority | Evidence and effect | Change risk |
|---|---|---|
| 1 | `upstream-forward.ts`, `proxy.ts`, `server/router.ts`, `codex-proxy.ts`, `antigravity/cloud-code-gateway.ts`. 100 of 120 abandoned requests kept generating in every trial. Raw streams can wait forever for drain or retry an interrupted first read. | High. Preserve a genuine empty-response retry, OAuth refresh and tool semantics. |
| 2 | `oauth/responses-websocket.ts:578` handles a rejected upgrade without settling. `codex-proxy.ts:1088` buffers native responses past headers and can send two responses. `pool/attempt.ts:87` awaits admission before deadline protection. | High. Preserve mixed mode, no replay and remaining attempt budget. |
| 3 | `codex-responses-adapter.ts:1266,1778`, `sdk-adapter.ts:597`, `gemini-proxy.ts:435` and `antigravity/cloud-code-gateway.ts:702`. Empty compaction, multiple text blocks, upstream error events and bundled thinking tags can lose output or report success. | High. Check provider-specific wire contracts and history. |
| 4 | `oauth/refresh-lock.ts:59` can spin on stale unlink failure. `registry/refresh-models.ts:587` can revert concurrent edits. `env.ts:512` and `config.ts:221` risk overwriting a credential. | High. Reproduce locally with isolated fake stores. |
| 5 | `server/router.ts:705` and `gemini-proxy.ts:253` keep models by session. Heap rose 7.8 MiB across checkpoints. `pool/continuation.ts:132` omits images from total bytes. `pool/activity.ts:132` leaks listeners. | Medium. Avoid credential sharing or losing the latest image. |
| 6 | `http-proxy/server.ts:262` returns incompatible catalog framing and can retain abandoned requests. `proxy.ts:220` accepts malformed paths and sends token counts to generation. | Low. Already reproduced with local fixtures. |
| 7 | `codex/favorites-launch.ts:172` drops refresh. `registry/load.ts:20` resolves disabled accounts. Core reads migrating preferences. | Medium. Check actual call sites and exported behavior. |
| 8 | SDK stream getters tee data, Gemini formats large objects without tracing, catalog identity work repeats and CLI loads bundled data at startup. Old private functions may be orphaned. | Measure separately. Exclude public or dynamically loaded code. |

Rejected so far. Ordinary Claude lock reads are at launch, debug trace writes are conditional, and the first stress run’s temporary sockets all settled. No speculative filesystem rewrite or connection-pool change.

### Audit log

- Wave 1 active on `codex/stability-20261227` at `c902e10` (read only). `audit_codex`, `audit_claude`, `audit_servers` and an independent Gemini 4 Neon XHigh audit of the original sources.
- Wave 2 active. `audit_state` and `audit_startup` are reading the same task branch. The first Claude and server reviews are in. A second Gemini 4 Neon XHigh review is challenging the cancellation and stream recovery design before implementation. A separate clean worktree on `codex/stability-catalog-20261227` is prepared for the isolated discovery fix.
- `audit_servers` is now the catalog worker, isolated on `codex/stability-catalog-20261227`. The conflicting chunked and length headers yield `UND_ERR_RES_CONTENT_LENGTH_MISMATCH` on a two-byte local response. The worker owns only the transparent proxy model-list fetch and its tests.
- The original outbound sandbox caught a Codex test attempting an external connection. It was blocked. Four test routes now use the existing fake Anthropic gateway, including the 6 MiB and over-limit frame fixtures. The fallback and no-auth tests require the right model and a deterministic upstream 429. An abort can no longer pass as success. All 67 Codex proxy tests passed under the extra loopback-only Node guard.
- Fixed the idle listener leak in `src/pool/activity.ts:132`. After 100 simulated polls the old code retained 101 callbacks. The new listener is removed on timer expiry as well as cancellation. One active listener and zero after abort, 14 activity and Claude trace tests passed. Next, close invalid request paths and verify the catalog repair.
- Claude request boundaries at `src/proxy.ts:220–273` now use the existing endpoint parsers. A token count authenticates, uses the same local estimate as transparent mode and bypasses generation and routing markers. Four malformed inputs originally timed out. All five new cases and 25 related tests pass, including a healthy request after each bad one. The next integration is the isolated catalog worker.
- Integrated the catalog worker’s `b408d9b` after reproducing a client parser error with a chunked upstream. Re-encoding replaces the length and drops stale transport and representation metadata. All 15 transparent server tests passed.
- Integrated the catalog worker’s `684dfa4` after two baseline timeouts. Both disconnects, one while waiting for headers and one while receiving the list, now close the upstream. All 17 server tests passed. The worker has no remaining changes.

### Cancellation and bounded work

- Group 1 passed typecheck, 3,520 tests (three unchanged skips), CLI and Core builds. Core declarations match the base. Generated outputs are kept separate for a final reproducible build. The external connection guard blocked 17 pricing feed requests and two account metadata lookups in unrelated fixtures, before any DNS lookup. No external provider was contacted.
- The initial independent Gemini audit and stream/state plan challenges all returned SUCCESS, no denied actions or failure reason. They warned about false retries on first-read reset, abort semantics, premature WS closes, registry rollback and pool deadline classification. The first group diff and a further plan review are with Gemini.
- Three independent workers have reproduced failures in separate installs from `825cdc1`. `audit_codex` on `codex/stability-oauthws-20261227` owns WebSocket transport only, `audit_state` on `codex/stability-poollimits-20261227` owns pool limits, and `audit_startup` on `codex/stability-registry-20261227` owns provider refresh. The lead owns all shared HTTP, adapter and UI changes.
- Six new tests failed against the original code. Upstream writes now respect backpressure even on the first chunk and exit on disconnect. OAuth retries stop on cancellation and discard replaced 401 bodies. Only a clean empty reply permits an opt-in second generation, using the rotated credential. Typecheck and 159 targeted tests passed. Next, test HTTP disconnects against each real SDK route.
- Integrated `7e5857e` after independently reproducing 13 failing cases. Rejected 401 and stalled 429 upgrades now close, a premature 1000/1005 close delivers a single failure, and terminal events remove the caller’s abort listener. All 65 transport and Core Luna tests passed. The WebSocket worker is finished.
- Integrated `8021c9f` after confirming missed deadlines, work after abort and unhandled rejections from both late operations. Admission shares the total pool deadline, preserves its separate first-token budget, and times out without marking a provider unhealthy. All 56 focused coordinator and dispatch tests passed. An uncooperative external credential resolver may still finish its own pending work.
- Integrated `2626656` after reproducing retained idle screenshots. The history limit now includes image bytes across sessions, preserves the text-only per-entry cap, and still retains a lone oversized newest entry by design. All 59 history, pool and Core tests passed. The pool worker is finished.
- The real loopback SDK matrix reproduced 10 of 14 HTTP leaks after raw forwarding was fixed. Both Codex WebSocket cases failed too. Graceful close and a dropped TCP connection need separate handling because upgraded sockets are half-open. All 16 cases now close the provider, including blocked unary calls and mid-answer disconnects. All 258 related tests passed. Next, run group 2 checks and review the registry worker.

### Provider state and configuration

- Group 2 passed typecheck, all 3,560 enabled tests and both builds. Three tests skipped as before. Gemini is reviewing the group. The pre-fix review of OAuth, WebSockets, image retention and pool buffering supported testing the transport cleanup and avoiding a second large serialization. The isolated credential worker `audit_claude` now owns malformed OAuth and delayed sign-in results on `codex/stability-credentials-20261227`. The registry worker is finished.
- Integrated `c5c5636` after independently reproducing nine races. Refresh now rechecks account and endpoint identity, preserves separate changes and skips obsolete results, including a deleted last account. Updated fixtures represent persisted state and retain all previous assertions. All 76 registry, UI, timeout and related tests passed. The synchronous check does not serialize multiple processes. Next, protect UI rollback and key replacement, and fix stuck refresh locks.
- The stale credential lock retried five simulated unlink failures without yielding or checking time. With a permanent file error this would freeze the process. It now backs off and honors the existing deadline and fail-open policy. All 56 related tests passed, including successful stale cleanup and live-holder serialization.
- The fake keyring reproduced a new server password being overwritten on its first read. The synchronous Entry API now runs after the module loads and before the fallback can go stale. A replacement clears just the old fallback, a normal migration still works, and a keyring-only save does not create a file. Typecheck and 46 related tests passed. No real credential storage used.
- Integrated `5e63716` after reproducing 14 failures. Malformed successful replies no longer overwrite a valid sign-in. Blank rotation fields preserve the old refresh token and damaged OAuth JSON cannot become a bearer credential. Existing identity metadata, optional fields and unexpired fallback remain. All 127 related tests passed.
- Mocked account usage and pricing side requests and made the near-expiry Copilot fallback explicitly fail its one simulated exchange. The four previously flagged suites now pass 38 tests with zero blocked connection attempts. Next, address rollback races and review the second credential change.
- A disabled Copilot account triggered all three credential and metadata lookups before being discarded. It now triggers none. All 28 registry and credential-policy tests passed. The first group 1 Gemini review reached the 12-minute limit with no response. A narrower retry is running with the same model.
- A failed server edit used to revert a newer URL and its cached endpoints. Replacement during credential lookup could also send the old key to a different account. URL changes and rollbacks now require the original account and endpoint to match. Both failures reproduced, including the ordinary rollback control. Typecheck and 147 related tests passed with the CLI changes below.
- A cached model list after a 401 allowed the CLI to replace a working credential with the rejected key. A second test showed the old endpoint could be contacted after an edit during the prompt. Both fixed, keeping manual-only providers exempt from discovery. The successful validation control still saves once.
- Integrated `123f5ae` after nine independent race failures. A pending refresh no longer restores a deleted sign-in, replaces newer credentials or reports the older account’s revocation as current. Overlapping lookups join the actual token being refreshed. All 98 targeted tests passed. Refresh needs one extra read, ordinary resolution still uses one. The last store read and write are not a cross-process transaction. The credential worker is finished.
- Integration exposed three further failures. A delayed Copilot lookup could restore a deleted account or overwrite a replacement. Conversely a metadata-only update during token rotation could lose the newly issued refresh token. The final read now distinguishes changed credentials from changed metadata. All 78 focused tests passed.
- A numbered ClinePass favorite lost its refresh callback, so a 401 ended the turn. The real SDK against a mocked 401 then 200 now sends the right WorkOS token on the second request, using the explicit callback or the matching account reference. Both failed before the fix. All 217 focused tests passed, including mixed launch.
- Gemini challenged the rollback approach. A new test saw a provisional server URL during the probe. Discovery now runs in memory with the previous address still in use, then saves the models and address together if the target still matches. The UI rejects an unverified key on cached fallback. 101 related tests passed, including removal and supersession.

### Session memory and request lifetime

- Group 3 passed typecheck, 3,615 tests (three existing skips) and the CLI and Core builds. Zero blocked network attempts. The published Core declaration still matches the starting commit. Group 1's first Gemini review timed out and the focused retry passed, with two minor suggestions to check. Group 2 timed out and is retrying. Group 3 review started.
- Both loopback tests retained the oldest idle session after 65 conversations. The API server and Gemini proxy now evict the least recently used session at 64, keeping an active conversation and all 65 ordinary models in the test catalog. 57 tests passed. Heap impact awaits isolated stress runs.
- Native mixed HTTP timed out in all three gated tests before the upstream finished its body. The first event now arrives immediately. Clean EOF, an upstream reset and a reader disconnect each finish exactly one audit record. Abandoned streams cancel their reader even with a custom fetch. 118 tests passed.
- A late 500 started a second call after cancellation, cancelling a fallback could set a five-minute cooldown or target the wrong reader, and the producer drained all 300 test chunks ahead of a paused client. Six failures reproduced using the real SDK with a fake transport. One demand-driven reader now covers initial and fallback responses, including a provider that ignores abort. Removed the duplicate private response pump and the unused primary argument, both internal to provider-factory.ts. 152 tests passed.
- Raw Cloud Code requests failed both unary and streaming token recovery, and ignored client close. The gateway now uses the same single OAuth retry, cancellation and drain handling as other passthroughs. The mock verifies that the discarded 401 body closes and the next request reuses the new token. 111 tests passed.
- Group 3 Gemini review completed successfully and identified a real difference from the CLI. Manual-only catalogs always skip discovery, so the Azure test could no longer save a key. It now receives the prior manual warning while a cached failure still blocks replacement. All three UI key tests and 23 registry tests passed.
- The same review identified a compatibility regression for absent values represented by null. Restored the previous lifetime and rotation defaults and clamped a positive sub-second Copilot lifetime to one second. Three new tests failed before the changes. 56 related OAuth tests passed with malformed payload checks intact.
- Gemini also caught the metadata race when a real token conversion copies the previous plan. Reproduced with a paid Copilot lookup overwritten by 'unknown'. Merge only fields changed by the concurrent writer. All 27 plan and refresh-race tests passed, and the combined 154-test review suite and typecheck passed.
