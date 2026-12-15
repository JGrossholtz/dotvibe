# ADR-36 · Project source access and reviewed specification edits

Proposed for [DV-327](../../tickets/DV-327/ticket.md) on December 15, 2026. Extends the standard project runner boundary in [ADR-04](adr-04-codex.md) and the [Spec viewer](adr-27-spec-viewer.md).

## Context

A person opening a ticket rarely knows every affected requirement. A change can cross the root repository and several submodules. Sending all the source at the start of every conversation is expensive and can reveal unrelated data. A text proposal alone leaves the next agent with no versioned change to inspect.

## Decision to evaluate

Keep the runner in its empty read-only workspace. For [DV-SDD-03], let ticket agents ask the worker for files and excerpts from a named Git revision. The worker resolves initialized submodules at the exact recorded gitlink with no fetch, branch switch or fallback to a newer checkout. List unavailable modules in the access preview and file results. Include local specification documents missing from the target commit in the reviewed inventory. A different inventory changes the scope of a reusable session.

Use the Codex App Server dynamic tool protocol for headless work. A tool request must match the current thread, turn and allowed tool. Native takeover uses the ticket-scoped command channel. A configured independent reviewer with permitted source access gets a fresh read-only consultation with no developer conversation and no way to approve. A tool response can contain source text and may reach the selected model. Keep provider frames and session handles private. The synthetic Print Studio exercise, project discovery and the selected-observation wording helper retain their own input contracts.

For [DV-SDD-04], the worker grants specification editing to the writable analyst in an embedded Spec discussion. An edit changes a private draft. Validate the projected tree, stable IDs and file scope before offering a combined diff. The human reviews one exact revision. Build the tree in a separate Git index, advance only the registered ticket branch with a checked parent and record the commit on the decision. A text-only bug diagnosis can satisfy the existing criteria gate without creating a commit. Architecture still uses the configured stage transition.

## Consequences

The scope covers committed text at the ticket revision and local specification inputs. Uncommitted code, private paths, large and binary assets, symlinks, ticket archives and known secret patterns are excluded. Pattern checks cannot identify every confidential file. Review the project before granting provider access. A sensitive file is unsuitable for an agent even when it has a source file extension.

Git and SQLite do not share a transaction. If a worker stops after changing Git and before recording a decision, the changed candidate blocks replay. Inspect the worktree and reconcile before retrying. External knowledge stores need a separate commit and review design. The Claude Code adapter remains specific to the isolated print review. A real model turn is still needed to evaluate how reliably agents choose and use these tools.
