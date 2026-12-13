# ADR-22 · Integrate one reviewed local commit

**Proposed for R1 on December 13, 2026.** [DV-249](../../tickets/DV-249/ticket.md) applies DV-GH-02 and DV-NFR-05 to the [stage command](../detailed_design/contracts.md#local-candidate-review) and the [Git adapter](catalog.md#blk-git--git-and-github).

## Context

A passed check can describe an uncommitted input, an earlier visit or another checkout. A reviewer needs the exact diff and evidence before deciding. A worker can stop between a successful Git write and its ticket update. Another tool can advance the branch to the same commit.

## Decision proposed

Keep the checked base, task branch, candidate, test run, scoped knowledge revision, pinned workflow, diff digest and required evidence together. Require a clean registered worktree and committed check inputs. Bind each linked mandatory task procedure to that worktree and to the knowledge directory selected by the primary checkout. Use the worker's [original check receipt](adr-21-transitions.md) and [verified results](adr-20-evidence.md). Display the complete supported text diff. Stop on missing, stale or unreadable evidence.

Use the local viewer for three attributed actions. First recommend the change or return it for correction. Then record a reasoned human decision about that exact packet. Finally confirm the local ref update separately. Recompute the packet at each request. Preserve the earlier receipts and permanently retire observed stale decisions in private SQLite. A temporary checkout of the target only blocks the action. Imported messages, CLI commands and host observations cannot issue these decisions. No reviewer agent receives the implementation conversation.

Allow only a local direct target at the selected base, without a remote binding or upstream, outside every [registered worktree](https://git-scm.com/docs/git-worktree). Require a [fast-forward](https://git-scm.com/docs/git-merge#_fast_forward_merge). Journal the intended result before using a single [Git ref transaction](https://git-scm.com/docs/git-update-ref) to verify the task tip and compare and update the target. Give the operation a unique [reflog](https://git-scm.com/docs/git-reflog) entry. A verified tip and matching latest entry allow completion of the original journal transaction, including its response and pending Markdown change. Recovery never issues another ref update. A missing or conflicting entry leaves the case unresolved.

## Trade-offs

This keeps the reviewed commit intact and avoids touching any working files. The check for a concurrent checkout, the Git write and the SQLite transaction do not share one lock. Use a dedicated branch and coordinate external writers. A newly checked out target, lost reflog, unavailable journal or conflicting edit can require human reconciliation. The original `standard-sdd@4` has no correction exit from Merge after a grant expires. DV-277 proposes a rule for that case. No existing ticket migrates automatically.

R1 trusts one private local worker and the person using its viewer grant. Automated viewer exercises verify enforcement in a disposable repository. Only the designated person can satisfy the human step of [AG-249](../../tests/agentic/AG-249.yaml). This local operation cannot merge a GitHub PR, verify a live branch rule, complete paired External Git integration, release or deploy. [ADR-08](adr-08-github.md) covers host evidence. See [IT-GH-003](../../tests/unit/README.md#it-gh-003--advance-a-reviewed-local-branch) for reruns.
