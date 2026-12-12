# ADR-07 · Local runtime and distribution

**Proposed for R1 on December 12, 2026.** The first CLI slice can evaluate the file and process boundaries independently. Adoption of the full stack and human review remain open.

## Context

[Manual work](../specs/prototyping.md) starts offline with one durable ticket. [Clarification](../specs/dialogue.md) needs a local writer, a recoverable message queue and a second browser that updates while Git and the model are unavailable. [The existing design](system.md) identifies eight logical blocks. They can share one process on each machine.

## Recommendation

- Use strict TypeScript for the CLI, daemon and browser. Compile for Node.js 24 and serve prebuilt React assets from the daemon. Ship one npm package with a `dotvibe` executable. Keep Python, Pandoc and the sample apps outside the installed runtime. Measure CLI startup on a small and a large checkout before introducing background indexing.
- Keep a single set of command handlers. DV-200 can call the local handler in process. Once DV-208 supplies a daemon, authenticate loopback HTTP clients and send mutations to the same writer. Check actor, project, operation, request ID, revision and scope at the boundary. Keep approvals separate from runner proposals.
- Keep project records in reviewable Markdown and YAML. Use the same logical IDs in Embedded, External Git and External Local projects. Resolve physical paths privately. Before a daemon exists, publish a complete file atomically. Use a worker-local SQLite journal for active commands and a separate rebuildable index when needed. Never recover a running job by replaying the index.
- For a reply, claim the open question, save the message and enqueue one continuation and its export in one transaction. Acknowledge local durability, then notify viewers via server-sent events (SSE). Export one immutable Markdown file per message, reconcile unfinished exports and batch Git synchronization. Reject divergent edits. Reconnect from a ticket cursor or snapshot. Keep the runner's acknowledged input cursor separate. See [DD-CHAT-001](../detailed_design/dialogue.md).
- Use Vite for the browser build. Evaluate React Flow with the [workflow editor](../specs/viewer.md) keyboard, named exit, layout and round-trip tests. Workflow YAML owns the graph. Defer the library choice until those trials. The editor and CLI must use the same validation, revision and migration rules.
- Invoke Git directly with argument arrays. Verify the selected ref and worktree before modifying anything. Keep GitHub optional behind an adapter, initially evaluate `gh` with local authentication. Keep the last refresh time, report stale state and reconcile uncertain requests. Never infer permission to merge from write access.
- Probe local Codex and Claude Code capabilities separately. Normalize structured output, cancellation, recovery and failures through [IF-03](catalog.md#if-03--work-session). Require enforceable scope, local leases and verified session bindings. Give independent review a new restricted context. Never export provider handles or credentials.
- Keep actor, worker and ticket IDs distinct. Reserve explicit handoff, role grants and remote conflict resolution for R2. Local locks cover one machine. Do not infer cross-machine exclusivity from a branch or assignment.

## Trade-offs and validation

One language shares types and browser tooling. Node adds an installation prerequisite and runtime startup cost. A compiled Go service would simplify delivering a standalone binary at the cost of a second language and a separate contract toolchain. Python remains useful for the bootstrap checks. Avoid requiring both runtimes in the product. SSE fits one-way updates with commands over HTTP. Revisit duplex transport only if a measured interaction requires it.

Test the handlers with the native test runner, Git operations in disposable repositories and UI contracts in two real browsers. Require the p95 target trial over 100 updates, restart and conflict tests, and separate real-provider trials. Verify clean installation and file semantics on Windows, macOS and Linux. Record exact candidates, independent agentic results and human decisions separately. See the [R1 implementation review](../../planning/implementation.md).
