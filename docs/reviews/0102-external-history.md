# ADR 0102 review

Round 1 reviewed bf831ee1. Findings use the reviewer's numbering.

## Opus 5.6 xhigh

No Critical findings.

- H1 Fixed. Connected recovery requires exact catch-up, otherwise stop. Q1 discloses loss of the session and the amendment to 0086.
- H2 Fixed. Pin a loop return head and defer cuts until promotion.
- H3 Fixed. Detached authority spans fresh input, reloads, links, notes and sinks.
- H4 Fixed. Request transactions compare logical roots before publication and forbid external inputs.
- H5 Fixed. Q4 makes invalidation explicit. Prefer strict refusal until a migration contract exists.
- H6 Fixed. Q5 assigns page ownership to the runner.
- M7 Fixed. Stable effect identities and unsent takeover results.
- M8 Fixed. Compensation recaptures the actual new generation or halts.
- M9 Fixed. Declare transaction bounds and retain the safe suffix on budget refusal.
- M10 Fixed. Bound the held generation's completion queue and report overflow.
- M11 Fixed. Durable leases only, bounded crash capture and incremental fingerprints.
- M12 Fixed. Scope binding checks and isolate transport randomness.
- M13 Fixed. Distinguish external pages from possible future HotState chunks.
- M14 Fixed. Add bounded redacted historical queries.
- L15 Fixed. Exclude process handles from disk and warn about old diff readers.
- L16 Fixed. Name the Ring 2 SQLite proof package, version and dependency script.

The changes to recovery, authority and ownership require round 2.

## Gemini 4 Neon high

- C1 Fixed. A typed history target selects the shared generated host path. Runner-owned pages and a batched ABI keep guest data independent of image lifetime.
- C2 Fixed in 2d483d1f. Hold the return head, replay the safe suffix under exact checks and distinguish budget refusal from traps.
- C3 Fixed. Specify access per hook and include external-only changes in requests, loop comparison, readers and CLI verdicts.
- H4 Fixed. Isolate SQL overlays, maintain incremental digests, cap eviction attempts and reconcile durable leases after restart.
- H5 Fixed. Reserve keys, encode empty batches, compare issues, separate discrete completions from network takeover and gate barriers.
- H6 Fixed. Keep handles off disk and trace editor, tape and temporary owners across collection.
- M7 Fixed. Pin SQLite for the isolated fixture, close handles before publication and deletion, cover video, comparison outputs and module registration.
- M8 Fixed. Expand all five proofs and link the proposed change from 0020 and 0086. Existing online promises still apply to games outside the protocol.
- L9 Fixed. Name module tiers and route state_after through the planner.
