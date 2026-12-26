# ADR 0102: Rewinding a game with external state

- **Date:** 2026-12-26
- **Status:** Proposed
- **Builds on:** [ADR 0002](0002-hot-state-and-checkpoint-spine.md), [ADR 0074](0074-core-and-optional-modules.md), [ADR 0084](0084-headless-replay.md), [ADR 0094](0094-awards-stats-and-saves-in-the-cloud.md), [ADR 0101](0101-hot-state-save-and-load.md)
- **Extends:** [ADR 0020](0020-live-timeline-and-rolling-dvr.md)
- **Amends:** [ADR 0086](0086-online-play-under-sausage-dev.md)

## Open questions

1. **When may we resume from the past?** Recommend a private writable fork for every mutable store and refusal while attached to a live peer in a game using this protocol. For an opted-in online game, recover a trap only by proving exact catch-up to the last committed tick. Failure can end the connected session. Keep today's online behaviour for games that do not opt in.
2. **Must every take travel alone?** Recommend self-contained by default. Allow explicitly local takes with immutable dependencies and a stated retention limit. Refuse export if neither is possible.
3. **How far should the first implementation go?** Recommend proving both a million-row memory store and a local versioned SQL store. Use a test-only SQLite fixture, with no database dependency for games or the engine runtime.
4. **What survives a schema change?** Recommend strict compatibility first. Adding a store invalidates older takes for that game and changing its schema requires a new session. Allow old takes again only under a future explicit, tested migration contract.
5. **Who owns the pages?** Recommend a generic runner-owned page store. Rules and compatible codecs reload. Changing the store implementation requires restarting the runner.

## Context

At tick 600 a city has a million residents. At 601 a household moves. A developer wants to inspect the old rent, change the tax rule and run the week again. Saving a million rows each second is expensive. Saving only the address of a database gives yesterday's game today's rents. A live peer has a third problem. Even perfect local history cannot take back what that peer heard.

We already have two parts of the solution.

- [host.Outside and Checkpoint](../../packages/host/src/session.blood#L10) carry opaque bytes beside packed and text state. [Going](../../packages/runner/src/outside.blood#L12) saves light physics and mixer state, expands it for disk and stages file requests across reload. Restore mutates physics before the mixer. [Session.rewind](../../packages/host/src/session.blood#L159) can halt after a partial change.
- [Keeper](../../packages/platform/src/keeper.blood) separates Live, Kept and Takeover. Only tick bytes replay. A private note crosses builds and stays out of takes. [TickTape](../../packages/observe/src/tick_tape.blood) allows 64 KiB per tick shared across keys and 64 MiB per take. [Dvr](../../packages/runner/src/dvr.blood#L7) keeps up to 16 MiB of those inputs across 30 seconds with keyframes every 60 ticks.
- [go_on and branch_from](../../packages/runner/src/scrub.blood#L122) already distinguish returning to the head from cutting the future. The latter cuts before checkpointing. [Online play](0086-online-play-under-sausage-dev.md#as-built-part-4) permits continuing with peers after local history was lost. [Teller](../../packages/awards/src/teller.blood) illustrates keeping an irreversible effect outside a repeated tick.
- [Take writing and reading](../../packages/runner/src/tape.blood#L357) distinguish versions 1 and 2 by the presence of tick bytes. [Headless replay](../../packages/runner/src/replay.blood#L10) also checks the pack set. [Take comparison](../../packages/observe/src/take_diff.blood#L34) has a separate reader. Comparing GameState alone would miss a wrong rent stored elsewhere.

### Experience elsewhere

[Unity Netcode](https://docs.unity.cn/Packages/com.unity.netcode@1.0/manual/prediction.html) runs predicted systems again from the oldest applied snapshot and warns about the CPU cost of many ticks per frame. Keep the replay distance bounded and measure the work between keyframes. [SnapNet's rollback account](https://www.snapnet.dev/blog/netcode-architectures-part-2-rollback/) describes how hard it is to restore particles and sound and the practice of tracking the triggering event instead. Let presentation rebuild. Neither provides evidence that a live authority can be forked by its client.

[SQLite's backup API](https://www.sqlite.org/backup.html) can copy a database to a private snapshot. Its [WAL documentation](https://www.sqlite.org/wal.html) explains how a long reader obstructs checkpoint progress. Use immutable application revisions and short reads in the proof. Avoid an open transaction per DVR slot. These sources give no latency or storage bound for our workload.

## Decision

A game opts in by binding history-aware services in its dev host. Keep the small changing state in GameState. Put each large store behind a typed service. At a completed tick the game state and the set of external revisions together identify the simulation. A provider chooses how it keeps history. The runner owns how long history is needed and which operations are safe.

### What participates

Register a fixed list before the first checkpoint. Each entry has a stable ASCII name, schema version, role, supported operations, byte limit and export policy. Reject duplicates, unknown required entries and incompatible builds. Use typed descriptors in code only. A store with several roles declares separate entries. A game with no new entries keeps today's paths and formats.

| Role | Provider obligation | Example |
| --- | --- | --- |
| Snapshot | Supply bounded bytes and restore them exactly | Existing Outside payload |
| Versioned | Pin an immutable root and open a private view or writable descendant | Population pages, database revisions |
| Recorded | Record the ordered observations the rules received, including absence | Network commands, query completions |
| Rebuild | Discard derived data and reconstruct from restored inputs before use | Spatial index with deterministic traversal |
| Independent | Never supply a rules input or replay an outward effect | Microphone, telemetry sink |
| Barrier | Report the affected interval and operations it cannot reproduce | Unrecorded live query |

A provider can decline any operation. Independent work cannot change a rule, including through timing. Default an unclassified external source to Barrier. Enforce this at the service boundary for participating games. Require a provider declaration for each enabled external module in generated glue. A custom adapter is trusted to describe its data flow truthfully. A barrier on a missing observation at T blocks paths that execute T. A complete checkpoint after T may start a new interval. An unversioned mutable dependency still needed at that checkpoint keeps the barrier open until replaced or detached with a complete baseline.

### Where code lives

- **Ring 0, Core.** Rules consume typed batches or deterministic views and produce ordered mutations. No service needs, I/O, clock, effort or runtime handles. The runner owns a pure Blood page pool and every pinned root. Its generic page algorithms can live in Ring 0. Guests exchange bounded page ranges by value and keep the row schema and rules. Use this for independently managed aggregates. A future [HotChunk](0101-hot-state-save-and-load.md#alternatives-considered) inside HotState should reuse the page algorithms if useful. This proposal does not change the state codec.
- **Ring 1, Core contract and Optional adapters.** Add typed service contracts beside Keeper in platform. A game orchestrator obtains a bounded batch, calls pure rules, then submits mutations. Production binds its ordinary store. Only the dev layer supplies historical views. No FFI in adapters or game logic.
- **Ring 2, Dev.** Extend host.Outside and runner.Going with a runner-owned registry, compiled into the host like other modules. Guest access uses a versioned host table with batched repr(C) calls via guest and generated CLI glue. Check the table version before binding. No provider code pointers or allocator-owned values survive guest unload. A native store belongs behind a Ring 2 service. No dev machinery in app/.
- **Reload tiers.** Tiers 0 and 1 preserve roots. Tier 2 reuses them after descriptor match. Tier 3 can migrate GameState as today, but an incompatible external schema or participant set refuses takeover before any mutation. Require a fresh session for that change. No implicit migration of stores.

The guarantee covers generated store bindings, input, Keeper, assets under pack checks, physics, mixer, network, voice and declared sinks. Audit every additional layer in [module glue](../../packages/cli/src/modules.blood#L22). In particular, restrict live Random to the live transport adapter for private ticket generation. Do not expose it to opted-in game hooks. Simulation randomness comes from rewindable RNG state. An unsupported binding fails the build or explicitly declares a barrier. The runner cannot detect hidden I/O in custom native code.

### Tick contract

At the start of tick T the orchestrator sees the sealed roots after T−1. Iteration order, key encoding and arithmetic are part of the provider schema. Batch reads must use those roots. Apply writes in declared order to private candidates. Seal the new set only after the tick succeeds. A transaction spanning stores has one visibility point in the runner. An external writer can enter only through a recorded import at a tick boundary. A read of a live aggregate is recorded input even if the query looks deterministic.

For example, read the prior district totals and the households that moved, then apply their deltas in household ID order. An internal sum is computed again under edited rules. For a remote sum keep the request identity, canonical arguments, completion tick, order, result or error. Compare requests before consuming replies. A changed request, extra reply or missing batch stops replay with the first mismatch. Never fill a gap from live data. Keep pending identities and consumption cursors in rewindable state. Tag work with a branch generation and drop stale deliveries. While inspecting or looping, retain the head generation and queue its completions up to the declared count and byte limits. Apply backpressure before accepting work. If a source cannot pause and overflows, invalidate live return with a diagnostic and require resynchronization. On a fork, cancel or deterministically reissue pending work against a private source, or refuse the fork.

Use one collision-checked Keeper key per recorded source, one versioned batch per tick including empty batches, before rules. Keep current limits. A large reply can name a pinned immutable object by digest and size. Takeover repeats the previous batch under ADR 0086, so consume each completion ID at most once. Trial writes stay private until successful takeover. A failed trial leaves old roots and cursors intact.

### Which operation is possible?

Intersect the capabilities of every required entry over the selected checkpoint, intervening inputs and destination. Recheck when executing. A UI hint grants no authority.

| Operation | Required behaviour |
| --- | --- |
| Inspect | Hold the current head. A direct keyframe needs only readable roots and rebuilt views. An intermediate tick also needs replay. Return restores the head. |
| Replay, loop or export by replay | Open disposable writable views from the starting roots for each pass. Recompute internal changes, supply recorded inputs and suppress outbound effects. Discard at pass end. |
| Branch | Reconstruct the target, then promote its private writable descendants to a new local generation. Keep the old future until success, then cut it as today. No merge or write-back. |
| Export | Require permission and complete dependencies for the chosen range, including its initial roots and every referenced reply. |
| Recover | A trap discards the unsealed tick. Exact catch-up below can restore the head. Starting a new future at an older safe checkpoint requires branch permission. Otherwise remain stopped with inspection available. |

A connected game opting in may inspect and return while peers wait under ADR 0086. It cannot resume from the past until an explicit offline adapter supplies future inputs and suppresses all sends. Choosing to continue from a loop tick away from the head, editing a past tick and a mutating request there have the same gate as branch. A preflight refusal preserves the head and timeline. Headless playback has no live capability. Networked games without the new protocol retain existing semantics.

For opted-in games amend the [online behaviour table](0086-online-play-under-sausage-dev.md) for both host and guest. Capture and pin a separate loop return head before playback, including the original DVR and telemetry. Bypass the destructive [runner rewind](../../packages/runner/src/main.blood#L184). Stop returns there unless an explicit branch succeeds. A failed branch leaves Return available. Reload while viewing requires a successful return first.

For a trap on the original timeline, retain the complete input and request suffix since the safe checkpoint, a per-tick simulation fingerprint and effect receipts through the last committed tick. Freeze live traffic. A fixed build restores privately and runs that suffix Kept before the ordinary trial tick. Change [Session.reload](../../packages/host/src/session.blood#L275) so no extra trial tick precedes catch-up. Compare packed state, physics, mixer, logical roots, pending IDs and ordered effect intents at each boundary including the start. Resume attached only on exact match and a transport that can reconcile the failed tick's ingress without loss or duplication. Otherwise stay halted, allow offline inspection and require disconnect or restart. Never resend prior effects. The ordinary safe-checkpoint branch rule applies to offline recovery.

Add an authority field (Attached or Detached) independent of TickSource, persistent across every hook, trial, reload and module frame. Version [SausageApi and SausageExt](../../packages/guest/csrc/sausage_api.h#L56) and the modules to carry it beside SAUSAGE_RUN_* and expose it through Keeper. Reject incompatible bindings. Detached Live accepts fresh local input but sees only private notes, offline sources and local sinks. Enforce this both at the host tables and in adapters including Teller. No automatic reattachment. Explicit disconnect closes links under the normal leave protocol before planning a fork. A refusal never disconnects peers by itself.

Allow store access in [requests](../../packages/cli/src/glue.blood#L175) through a private transaction without recorded or live reads. Compare canonical simulation fingerprints including external logical digests in [request detection](../../packages/runner/src/request.blood#L157), loop comparison and undo. Gate promotion before publish. Record each committed change in same-tick order, even when only a root changed. Treat editor writes the same way or refuse before entry.

Keep effects gated from before restore through reload hooks, requests, draw and replay until return to live. A branch runs locally, even when taking new player input. Its sinks stay private. Only a successful original live tick may release staged external effects. Takeover returns an explicit unsent result and leaves work pending for the next eligible tick. Identify effects by original session, tick, sink and ordinal, preserving IDs on retries and checking payload equality. Keep receipts outside rewound state. Require an idempotent sink or a barrier for a write whose acknowledgement can be lost. This protocol offers no distributed commit or undo of a delivered effect.

### Checkpoint and lifetime protocol

Extend host.Checkpoint with a separate in-memory history handle excluded from JSON and disk via a wire-only checkpoint type. Leave the existing outside bytes and their footer alone. In the opt-in path make capture fallible. Provider operations are batched over the registry.

1. **Capture.** At a quiet boundary after tick and ordered requests, seal the roots and acquire pins. A revision is scoped by provider, schema, store identity and immutable root identity. Tick numbers and recycled slot numbers are insufficient. Publish a checkpoint only with the complete set. Unwind partial pins on failure.
2. **Prepare.** Hold a return checkpoint. Resolve every dependency, reserve scratch space, stage private views and validate inputs before touching the displayed world. On refusal abort candidates in reverse order. Run restore and any intervening ticks with the display and external effects frozen.
3. **Publish or abort.** Bind candidate views before guest load or hooks. Keep the previous roots pinned. Publish by a single infallible local swap after all fallible work including the new checkpoint. Only then cut DVR, tape and telemetry. If legacy physics, mixer or guest load failed after mutation, restore the return checkpoint under the same gate. A new instance may run on_reload and change state. Treat successful compensation as a new generation, recapture and pin its actual roots, report the change and apply the same exact-match gate for live return. If that fails, halt with both diagnostics and expose no mixed world. Atomic visibility does not imply all providers can undo a partial load.
4. **Release.** Use runner tracing at safe points. A cloned checkpoint copies a generation-checked handle. Trace the session's safe checkpoint, DVR, scrub and loop return heads, tape start, request undo copies, trials, active operations and exports, plus recorded object references throughout retained ranges. Register temporary owners before collection can run. Release an unreachable root once, then let its provider reclaim shared pages. Drain on close. Persistent local exports have separate durable leases.

Bound retained bytes and pin counts per provider and in total. Charge shared pages once, including private dirty pages and outstanding work. Evict the oldest complete DVR intervals first. Never silently evict a pinned take, recovery point or active view. If space is still short, end recording at the last complete tick or refuse the operation before mutation. Require maximum dirty bytes, pin count and scratch per transaction in the descriptor. Reserve those maxima before execution. Excess aborts the candidate. Handle history.over_budget separately from Session.checkpoint's halt path and retain the prior safe point and replay suffix. If even that fails pause with a diagnostic. Keep pinning, I/O and collection off hot rules paths. Preallocate bounded buffers and test hot batch access and mutation with private zero-allocation budget wrappers.

### Takes and inspection

Write version 3 only for opted-in history. Keep the v1/v2 readers and existing packs and optional tick bytes. Require an exact descriptor match for a history game, including when offered an old take. No silent default roots. Old runners reject v3. Older tape diff can ignore the version and miss store differences. Require a v3-aware reader for comparisons. Update both readers, replay output, crash takes, exports and diff.

Add a required history object to take.json with mode, ordered provider descriptors, starting logical root digests, dependency sizes and digests, and per-keyframe logical state digests. Record a final digest too. Hash canonical logical content in stable order, independent of allocation or branch IDs. Use SHA-256 for objects. Maintain live fingerprints incrementally for recovery and comparison. Compute object digests at export or reuse cached immutable hashes. Allow incremental trees with a schema-defined layout. Compare at common boundaries and report the first observed differing provider and interval even if GameState matches. An edited build may diverge. Report it separately from missing input.

Bundle only explicitly exportable data under history/ named by lowercase hex digest. Only providers with durable roots support local leases. A local take uses the same manifest with a named local resolver and expiry. It pins dependencies until expiry or explicit removal. No credentials, private notes, raw database paths, executable queries or network fetches. Resolve only configured providers. Check schema, counts, sizes, aggregate quotas, safe regular files and hashes before opening a view. Reject corrupt, missing, expired or forbidden dependencies. Publish only complete takes via a temporary directory. Crash capture may pin an authorized durable lease for later bundling. Never copy an unbounded store on a trap. Without a lease or an already complete bounded bundle report why there is no replayable crash take.

Provide an optional read-only inspect(root, query) through DVR for a pinned view. Providers allowlist fields and typed queries, redact results and bound rows, bytes and work. No SQL or live fallback. A developer can ask for one historical rent even when bulk export is forbidden. Expose the operation matrix, limiting provider and interval, pinned bytes, root counts, lease expiry and eviction reason in DVR text and JSON, with blocked spans on the timeline. Redact payloads. Use core.Diagnostic with code, path, expected, actual, did_you_mean and fix. For example, history.expired at history.population reports the required revision, its expiry and how to obtain a bundled take. Accept unambiguous CLI shorthand and normalize to typed options.

## Rollout

| Slice | Scope / files | Needs | Acceptance proof | State |
| --- | --- | --- | --- | --- |
| 1 | platform, host, guest, cli glue, runner registry and operation planner | Acceptance | Fake two stores. Fail each acquisition and restore in turn, including failed compensation. Check no mixed view, no premature cut, zero leaked pins and old games unchanged. | planned |
| 2 | runner DVR, requests, loops, reload, traps, net_dev and Keeper integration | 1 | Real peer hears no repeated sends. Refuse online branch, stop back at the head, prove exact catch-up and refusal on mismatch, detached reload with no live notes or sends, and bounded completion overflow. Trial trap, cancellation, stale replies, same-tick edits and undo preserve roots. Repeat existing keeper and net proofs. | planned |
| 3 | observe, runner, cli, take v3 and timeline | 2 | Old fixtures, local expiry, missing and damaged objects, oversize manifest, forbidden export and fresh-process bundled replay. Diff detects an external-only change. | planned |
| 4 | Pure Blood example and dev_proof | 3 | One million rows, 30 seconds, sparse and all-page writes. Compare against full-copy oracle at keyframes and between them, fork twice at one tick, verify bounded eviction and zero hot allocations. Report retained bytes and p50/p95 capture, restore and replay time. | planned |
| 5 | Test-only Ring 2 Dev packages/history_sqlite, [SQLite 3.50.4](https://www.sqlite.org/releaselog/3_50_4.html) amalgamation pinned with verified checksum in tools/build_deps.ts, dev_proof | 3 | Append immutable parent-linked revisions and deltas in a temporary database. Fork twice, change a sum, replay offline after deleting the original, expire a lease, interrupt a write and show the source never changes. | planned |

Register new proofs in compat/checks.toml as they land. Run the native fixture under the address sanitizer if it adds C. Use Bun for repository scripts. Keep both stores out of engine vocabulary. Measure the SQL fixture separately from the memory example.

## Alternatives considered

- **Put everything in HotState.** Best default for small games. Copies unrelated data on every full checkpoint and cannot own a live peer.
- **Record every answer.** Good for remote inputs. Freezes an old internal sum when an edited rule should compute a new one.
- **Require database time travel or distributed transactions.** Excludes plain arrays and many services. Private roots cost storage but make failure local.
- **A single rewind flag.** Would deny useful inspection of read-only history or allow unsafe writes on resume.

## Limits & risks

- **Small case.** A game with one leaderboard query should need just a recorded batch and a gated sink. A fresh query after branching has no historical answer. Refuse unless an offline source is bound. Existing games pay no registry cost.
- **Large case.** A million counters changing on every tick defeat page sharing. A 4 KiB page touched once per resident can cost far more than a delta log. Measure both churn patterns and shorten the window visibly. No guaranteed 30 seconds.
- **Pre-mortem.** A forgotten undo copy loses its root, an old worker writes into a fork, or a crash take exports personal data. Force collection between every operation in tests, race generations and seed forbidden payloads in export tests. A lying adapter remains outside the guarantee.
- No persistent branch UI, automatic reconciliation with a live server, general SQL API, production save format or network rollback algorithm. The cost of retaining real simulation workloads remains unknown.

## As built
