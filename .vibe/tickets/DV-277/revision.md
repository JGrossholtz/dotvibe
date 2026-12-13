# DV-277 · Correct an expired approval in Merge

The [owner's decision](messages/msg-277-rule-decision.md) authorizes preparing the revision proposed at `8264af54b3d39ed7542a9bf92fc9c5394da0ad19`. These edits and the [standard workflow draft](standard-draft.yaml) are for review. The [active workflow](../../workflow.yaml), ticket pins, specification files, test revisions and previous results stay unchanged.

## SPEC-DV-001 · Proposed revision 6

Append the following text to the indicated rows in the [product specification](../../docs/specs/product.md) at revision 5. Retain the existing requirements on branch protections, bounded retries and explicit migration.

### DV-GH-02

> Bind review, human approval and integration to the exact candidate revisions, target bases, resulting changes and required evidence. When an affected input changes or required proof is lost, retire the decision and preserve it for audit. Restoring prior bytes does not revive that decision. Reconcile all possible effects before permitting correction or another integration attempt. A confirmed effect can complete its original receipt once. Never repeat or undo an external effect automatically.

### DV-FLOW-05

> If the current Merge decision has expired and no write is pending, uncertain or already applied, offer an explicit manual `candidate_changed` outcome to Fix. Require an authenticated human, a reason and a fresh preview of the affected revisions and evidence. Recheck the conditions under the writer reservation. On success, preserve the ticket, files and history, open a new Fix visit and require fresh tests, independent review and a new human approval. Pause at either retry limit. The return never writes a target branch or launches an agent.

### DV-FLOW-06

> Keep a ticket on its pinned workflow until a person confirms migration separately. Show the old and new exits, affected visits and decisions. A migration cannot resolve an uncertain effect, reinstate an expired decision or grant permission to integrate.

## SPEC-UI-001 · Proposed revision 6

Add this paragraph to [REQ-GRAPH-003](../../docs/specs/viewer.md#req-graph-003--model-returns-and-abandonment) at revision 5. Review it together with the separate [DV-276 additions](../DV-276/revision.md) before assigning a published revision.

> In Merge, show which revision, change or evidence invalidated the approval. Distinguish an occupied target from an expired decision. Explain any unresolved effect or exhausted limit that prevents a return. Before confirming a return to Fix, show the preserved worktree, previous decision and checks to repeat. Canceling keeps the current visit. A simulation may illustrate the route but cannot establish absence of effects.

## Gate and recovery contract

The draft reserves `standard-sdd@5` as a proposed successor of `standard-sdd@4`. Its one new edge is `merge.candidate_changed → fix`. Its label selects an outcome. The engine must enforce the following checks and reject activation if it cannot do so. If another revision is published first, rebase the proposal on that revision and review a new diff.

1. Reconcile the original operation ID, local journal, target tips and any remote or paired effects. If a target has moved, establish the new base and resulting diff, and prove that the earlier operation did not write. An inaccessible target or inconclusive history is uncertain.
2. Require an expired decision on this exact Merge visit. Show the old decision, affected inputs and the current candidate. A temporary checkout alone can delay integration without invalidating the approval.
3. Accept the reviewed revision, a unique request ID and a nonempty reason from the authorized person. Recheck the visit, actor, inputs, limits, ownership and absence of effects immediately before recording the return. Reject a stale preview. A repeated request returns the first receipt. A conflicting use of its ID fails.
4. Save the actor, time, reason, previous decision reference, reconciliation result, revisions and both visits with the transition. Retain previous test and review records. Require **Fix → Test → Review → Validation → Merge** with new evidence before another separate integration request. Recheck branch protections and both repositories where applicable.

## Acceptance examples for review

| Exercise | Required result |
|---|---|
| Change the candidate or lose required proof, then restore the original inputs | Old approval remains retired. A fresh preview can offer a return only after absence of effects is verified. |
| Occupy the target without changing it, then release it | Pause while occupied. Recheck the original candidate and approval. No return on occupancy alone. |
| Move the target before the first write | Reconcile the new base and diff. Require fresh checks, review and approval on the replacement. |
| Lose the reply to a write or complete only one repository | Hold for reconciliation. Neither a return nor a repeated write is allowed. Use [DV-248](../DV-248/ticket.md) for a partial pair. |
| Find proof that the original operation succeeded | Finish the original receipt once. Do not return or write again. |
| Cancel, change the preview inputs, or request the return as an agent | Preserve the visit and target. Record the applicable refusal without granting authority. |
| Exhaust either retry limit | Pause for human intervention without opening Fix. |
| Confirm a valid return twice with the same request ID, then restart | One Fix visit, one return receipt, unchanged target and retained history. Each later gate requires current proof. |
| Inspect an existing version 4 task after a version 5 proposal | No inferred exit. Require a separate reviewed migration. |

Exercise AT-06, AT-10 and MT-GRAPH-003 against the proposed change. Review the affected [DV-218](../DV-218/ticket.md), [DV-224](../DV-224/ticket.md), [DV-247](../DV-247/ticket.md), [DV-248](../DV-248/ticket.md), [DV-249](../DV-249/ticket.md) and [DV-250](../DV-250/ticket.md) cases and dependent pins before activation. Preserve the earlier [AG-277](../../tests/agentic/AG-277.yaml) result as evidence of the original proposal only. The documentary exercise cannot establish live integration behavior.
