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
