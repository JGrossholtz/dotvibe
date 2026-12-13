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

## Keep findings independent of code delivery

[DV-203](../../tickets/DV-203/ticket.md) proposes [REQ-PROTO-004](../specs/prototyping.md#req-proto-004--turn-findings-into-a-spec-proposal) through [IF-07](catalog.md#if-07--documentation-review). Measurements can remain useful after closing the trial. Capture an attributed finding with the observed checkout fingerprint in the existing [message journal](../detailed_design/contracts.md#trial-findings). Preserve it across retries and corrections. Store references to authorized evidence without copying media.

Reuse [documentation review](adr-24-documentation.md) for amendments and child creation. Bind the parent and selected observations separately from the wording of a new requirement. A correction invalidates a pending proposal that cites it. Review after abandonment needs the original records and current baseline. It does not need a live worktree.

Keep the manual stage free of automatic agent actions. For an explicit request, reuse [one isolated text turn](adr-04-codex.md) with the project's Spec analyst and the exact selected observations. Disclose the input before launch. The developer chooses any wording to include. This costs a manual transfer and prevents a generated response from becoming a submitted or approved revision on its own.

[IT-PROTO-005](../../tests/unit/README.md#it-proto-005--propose-a-spec-from-trial-findings) uses local fixtures including simulated agent output. Separate checks cover payload availability, live provider behavior and release acceptance.

## Keep the original route when a task becomes a trial

[DV-205](../../tickets/DV-205/ticket.md) proposes [switching an existing task](../detailed_design/contracts.md#switch-an-existing-ticket-to-prototyping) without moving its branch, worktree or attachments. Reuse the [takeover reservation](adr-25-takeover.md) for a separate pause. A developer can decline a preview while work continues or return a reserved workspace without closing the visit. Verify the path back and its visit limits before asking the developer to interrupt a writer.

The viewer confirms the reviewed workflow comparison. Record the original workflow, registry, visit and automation reference in a transition. In one local transaction, close the old visit, retire queued continuations, release the reservation and journal the manual state. A later return verifies this origin against the worker's receipt. Keep the original pin even when project defaults change. Require a new Spec visit because manual experiments can invalidate every earlier gate.

A direct return keeps the current checkout. A selected return adopts only the prepared worktree and preserves access to the trial. A linked pull request requires the original branch. The first implementation allows repeated direct trips within workflow limits and one prepared handoff. Further diversion after that handoff needs separate worktree lineage. Current runners still require a matching live definition. [DV-216](../../tickets/DV-216/ticket.md) covers publication and explicit policy migration. [IT-PROTO-006](../../tests/unit/README.md#it-proto-006--switch-a-task-to-manual-experimentation) exercises both paths with local Git and offline process fixtures.
