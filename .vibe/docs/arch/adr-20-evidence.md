# ADR-20 · Compare test results with local inputs

**Proposed for R1 on December 13, 2026.** [DV-239](../../tickets/DV-239/ticket.md) exercises REQ-TRC-004, REQ-TRC-005 and DV-SDD-02 through [IF-05](catalog.md#if-05--evidence-status).

## Context

A test can cover several requirements and can outlive a workflow visit. A link tells a reader where to find the test. The result remains meaningful only with the procedure, candidate, inputs and evidence that produced it. A later Git commit can contain the evidence record itself.

## Decision proposed

Keep registrations in the knowledge tree and native scripts in their project locations. Read explicit IDs in existing Markdown procedures and YAML cases. Hash the registration, native source, active requirement sections and revisions, linked architecture interfaces, declared contracts and source workspace. Resolve both Git heads when available. External Local uses a digest of the spec documents and interfaces. Bind the report to the worker and selected release.

Prepare an empty report in the worker's private directory. Import completed observations and verify file size, digest and expiration. Write one immutable receipt per run in the knowledge tree. Preserve the procedure, input hashes, environment and evidence references. Local report contents and media stay private. A repeated import of the same report returns the original receipt. Older commit annotations with explicit outcomes remain historical. Read the corresponding definition from reachable embedded history when possible.

Use the [local Git index](adr-19-trace.md) for links. For validation, select task cases for the requested version and examine the most recent report of each. An edit, a missing input, conflicting outcomes at one timestamp or a changed revision requires a rerun. Missing or expired evidence prevents a successful result from establishing validation. Preserve a recorded failure independently. Check every mandatory case. A human gate or an exemption must refer to the current review digest, including the workflow, version and check results. Present active requirements once per ancestor and count exemptions separately.

## Boundaries

Recompute on each read. A refresh is a snapshot while local edits continue. The two-second local query budget needs measurement on larger projects. A receipt can accompany a later review commit. That commit is a new candidate even for a documentation-only change. There is no implicit equivalence. An unchanged Git head with a modified file can also invalidate the result.

This is single-worker evidence verification. Hashes detect changes and cannot prove who performed an external test. Keep human decisions on the workflow side of the interface. Until that integration, reads leave required approvals outstanding. Artifact preview, sharing, extensions and purge belong to DV-240 and DV-241. See [the report contract](../detailed_design/integration.md#current-test-evidence) and [IT-TRC-002](../../tests/unit/README.md#it-trc-002--compare-current-and-historical-results).
