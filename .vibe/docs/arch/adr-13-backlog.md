# ADR-13 · Release order and changes of target

**Proposed for R1 on December 13, 2026.** [DV-231](../../tickets/DV-231/ticket.md) exercises the [backlog](../specs/backlog.md) and [version](../specs/versions.md) contracts.

## Context

A version number does not express a team's work order. A ticket can keep its PR when its delivery target changes. One editor can still have yesterday's order open while another moves the same child.

## Decision proposed

Keep the target on the ticket. Keep group order, a numeric rank for each ticket and the Immediate queue in the shared backlog. Use a null group for Unscheduled. Preserve existing ranks until a move renumbers the destination in steps of 100. Resolve ties by ID. Display imported targets that lack a release record and let the owner define them. Retain the release objective, explicit status and optional metadata in the release file.

Read the plan, release files, manifest presence and ticket records into one revision digest. An authenticated writer supplies that revision, an idempotency key and an anchor. Show the current order when the digest differs. Never infer a new Git base from a version. Record the actor, time, reason, previous and new targets together on a cross-group move. Report later prerequisites and children with a different target through the current projection.

Prepare the exact before and after contents in the worker's private SQLite journal. Rename complete files and save a replayable receipt. On restart or before serving a board, recover outstanding writes only if every path still matches its old or intended contents. Preserve an intervening edit and report a conflict otherwise. A version with a frozen status or a published manifest cannot accept a move. Empty an editable release before canceling it. DV-219 separately owns approval of a new epic decomposition.

## Trade-offs

The digest can reject a move because of an unrelated ticket edit. A fresh read lets the user reconcile it. One local worker serializes commands. Direct file readers can observe the interval between two renames. Git synchronization across machines still requires conflict resolution. A local clone checks portability and leaves the second-machine exercise open. In the dotvibe seed, the ranked task inventory and same-release epic checks remain in force.

## Verification

Run [IT-BLG-001](../../tests/unit/README.md#it-blg-001--change-a-release-plan) and [AG-231](../../tests/agentic/AG-231.yaml). Inspect the ticket, shared order, current PR and Git refs before and after the move.

## Personal views and urgent work

[DV-232](../../tickets/DV-232/ticket.md) applies REQ-BLG-003 through REQ-BLG-006 to the same order. Keep explicit ranks first. Append new unranked work by priority and stable ID. A separate list of urgent IDs precedes every group. Preserve normal positions while urgent, including moves to another group. Append an actor, UTC time, action and ticket ID to `immediate_history` in the same backlog write. Show these events on the ticket without rewriting the inputs of an active discussion. Hide a closed import from Immediate at read time. Record its removal at the next planning write. Reconcile an interrupted prototype close before a new trial.

A local identity is an explicit preference for this project and worker. Keep it separate from the viewer grant and message author. A designated linked assignment source uses the numeric [authenticated GitHub account](https://docs.github.com/en/rest/users/users#get-the-authenticated-user) and [issue assignees](https://docs.github.com/en/rest/issues/issues#get-an-issue), including PRs. Verify the account on both sides of the lookup. Use [GitHub CLI](https://cli.github.com/manual/gh_api) with GET and a fixed projection only after the viewer selects the exact destination. Cache IDs, source binding and check time outside Git. Mark the snapshot stale on a failed check, offline operation, an account change or after five minutes. This initial freshness interval does not trigger a network request. A changed destination has no snapshot until checked.

A personal view cannot change eligibility. Disable reordering under filters and allow explicit restoration of an urgent ticket. For competing granted replies, sort by shared order when an existing dispatch event occurs. Continue to verify every grant and session. A queued project check still requires separate authorization. Show the next reviewable check across the full plan, with reasons for earlier exclusions. Running jobs retain their slots. Ranking, filtering and previewing cannot schedule work.

[IT-BLG-002](../../tests/unit/README.md#it-blg-002--handle-urgent-and-personal-work) uses disposable projects and offline peers. Live GitHub reads, multi-machine synchronization and the separate release exercise need independent evidence.
