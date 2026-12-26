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
