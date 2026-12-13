# ADR-19 · Navigate local Git history

**Proposed for R1 on December 13, 2026.** [DV-237](../../tickets/DV-237/ticket.md) exercises REQ-TRC-001 and REQ-TRC-002 in [Commits and test evidence](../specs/traceability.md).

## Context

A single change can implement several requirements. An external documentation checkout can share Git objects with the source checkout. A suggestion on a PR or a ticket's current PR can point at an unrelated change. A review needs the origin of each reference.

## Decision proposed

Use the active local HEAD of each registered checkout. Key a commit by the repository ID and full object ID. Follow [Git history](https://git-scm.com/docs/git-log) with replacement objects and lazy fetches disabled. Read explicit fields with [Git's trailer parser](https://git-scm.com/docs/git-interpret-trailers) on stdin outside the source tree. Deduplicate within each family. Match requirements to their records, including the original product IDs. Keep the provenance of each direct edge. Count one commit per repository and ID across descendant matches while showing all the matched records.

Use [full commit verification](https://git-scm.com/docs/git-rev-parse) before showing the [first-parent file list and patch](https://git-scm.com/docs/git-diff-tree). A root change compares against an empty tree. Disable text conversion and external diff programs. Treat filenames and patch text as data. Show a missing patch above the 8 MiB read limit. No action runs from the project, edits commit messages or updates remote refs.

Cache only author names, dates, subjects, object IDs, parents and trailer IDs in the worker's private `trace.sqlite`. Extend a verified ancestor or replace the projection on another history. Re-read editable knowledge, reject invalid ancestry and apply reviewed sidecars before committing a cache update. Keep the last readable history marked stale on a failed Git refresh. Surface missing records, mismatched trailer types, shallow clones and annotations outside local history. Use one background reader at a time so Git traversal and SQLite contention leave the daemon available.

## Limits and checks

Each query loads the metadata for the selected history into memory. This is a simple starting point for local projects. Measure large histories before adding persistent per-edge tables or a long-lived indexer. A checkout must remain locatable and authorized. A stale snapshot cannot supply an unavailable patch. The index represents current documents and reachable changes. [DV-238](../../tickets/DV-238/ticket.md) owns integration mappings. [DV-239](../../tickets/DV-239/ticket.md) covers test evidence and validation. See [the read contract](../detailed_design/integration.md#current-commit-links) and [the verification steps](../../tests/unit/README.md#it-trc-001--inspect-an-explicit-change).
