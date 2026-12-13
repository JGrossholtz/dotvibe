# ADR-16 · Keep the receipt and verify the checkpoint

**Proposed on December 13, 2026 for DV-212, DV-227 and DV-213.** Applies to [IF-03 and IF-06](catalog.md) and [REQ-CTX-003](../specs/context.md).

## Decision to evaluate

Keep one native session per compatible visit and role on the selected worker. A local command ID identifies an effect independently of any provider session. On a missing acknowledgment, compare the input and replay the recorded receipt. A missing handle can require a new session. It cannot authorize repeating an accepted effect.

For a Spec question or proposal, record the message, compact handoff, action outcome, session state and consumed answer in one SQLite transaction. Export the two portable Markdown messages and reconcile ticket fields from the journal. Keep a pending export or an unfinished launch visible. Refuse recovery until the conflict is resolved. No timeout alone can prove that a process stopped.

A shared checkpoint carries revisions, workspace fingerprints, changed paths, decision and evidence references, open question and next action. On the same worker, compare it with the original receipt and authenticated messages. Resolve the current pinned requirement sections and instructions, fingerprint the registered worktree and recheck the last local check. A changed clean candidate needs a new review. A changed dirty checkpoint needs reconciliation because the worker cannot prove that the edits survived. A stale result stays historical.

An explicit owner preview and grant can launch a new native session for the queued reply. Include the current request, criteria, verified prior answer pairs, latest question, still unsent contributions and current check results. Exclude native identifiers, transcripts and process diagnostics. Surface the reason for the recovery and require a distinct new handle. The grant does not approve any proposed criteria.

## Consequences

The [runner](adr-04-codex.md) can exit while waiting. A private worker journal makes receipt replay and conflict detection possible without a hosted queue. Recovery from a missing worker database and transfer to another worker need separate verification. The current path covers Spec pauses only. Each additional stage boundary must implement the same contract. Keep independent review paused until its permitted inputs and filesystem can be enforced. Never send the implementer's handoff narrative to a reviewer.

Use [IT-CTX-003](../../tests/unit/README.md) to reproduce a lost acknowledgment, an expired handle and stale evidence. A live provider recovery and an independent reviewer on a real change need separate trials.
