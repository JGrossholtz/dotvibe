# ADR-14 · Keep a trial and its review candidate separate

**Proposed for R1 on December 13, 2026.** [DV-204](../../tickets/DV-204/ticket.md) applies [REQ-PROTO-006](../specs/prototyping.md#req-proto-006--integrate-selected-changes) to a [manual trial](../detailed_design/contracts.md#prototype-selection).

## Context

The trial can mix useful changes, unrelated ideas and unfinished work. A target may advance during review or conflict with one selected line. Reviewers need the exact resulting diff and evidence for the final commit. The developer needs the trial and any work in progress to remain available.

## Decision proposed

Keep one ticket, the original branch and its registered checkout. Select complete commits in source order or individual hunks of the [committed diff](https://git-scm.com/docs/git-diff). Save IDs and digests on the ticket. Rebuild the chosen delta on its original base in a temporary Git index first. This prevents a full postimage from another hunk entering a [three-way application](https://git-scm.com/docs/git-apply).

Read a live remote tip only on an explicit prepare, resolution or workflow handoff. Verify the configured destination and tip twice. [Fetch](https://git-scm.com/docs/git-fetch) only missing objects for the selected branch without updating local tracking refs, tags or `FETCH_HEAD`. Passive reads expose the last observed target as unverified. A new base gets another [worktree](https://git-scm.com/docs/git-worktree). Retain previous folders, selections and resolutions.

Reserve the command before changing a worktree or ticket. Store the affected files, original conflict regions and unchanged index entries privately. Require a reviewed staged resolution confined to those regions. [Create a commit](https://git-scm.com/docs/git-commit-tree) with ticket, specification, requirement, selection and experimental commit trailers. Verify the checkout, base, resulting commit and diff against the private registration. Keep machine paths and raw patches out of the ticket.

Allow a [reviewed action](adr-18-local-actions.md) on the clean prepared checkout. Recompute the applicable [evidence](adr-20-evidence.md) on that revision. Only a separate viewer decision can start a fresh Spec visit on the chosen standard route. Preserve the earlier workflow and the trial folder. [Local integration](adr-22-integration.md) has its own authorization.

## Trade-offs

The developer can reopen a trial after a conflict or compare earlier preparations. Worktrees and Git objects consume disk. The first adapter supports bounded linear text changes and ordinary conflict markers. A complex merge, a dependent selection or an edit outside a conflict can require a new trial commit and selection. Avoid concurrent Git writers. An interrupted write between Git, a registration and the shared ticket can require manual reconciliation. Never retry an uncertain effect automatically.

[IT-PROTO-004](../../tests/unit/README.md#it-proto-004--verify-a-selective-integration-candidate) covers local and file-remote Git with disposable projects. Host permissions, paired external knowledge branches, restoring a diverted standard task and release manifests have separate acceptance paths.
