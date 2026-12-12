# DV-276 · Manual workflow revision for review

The [owner's decision](messages/msg-276-rule-decision.md) authorizes preparing the rule below. The source proposal is `a0099f521bdaa6530035d4efe11fbaef00d4d132`. Keep the active files, test revisions and ticket pins unchanged until explicit activation. This draft uses the existing requirement IDs.

## SPEC-UI-001 · Proposed revision 6

Apply these paragraphs to the [workflow editor](../../docs/specs/viewer.md) at revision 5.

### REQ-GRAPH-003

Append after the terminal resolutions paragraph.

> Abandonment ends the current experiment visit. A terminal stage has no outgoing transitions. Only an explicit reopen command can start a new manual visit on the same ticket. Preserve the reason, actor, time, discussion, evidence references, worktree and prior visit history. Enforce finite limits within each visit. A loop limit pauses the visit for human intervention. Reopening provides no delivery credit.

### REQ-GRAPH-004

Append after the structural checks.

> A reachable manual handoff can provide a route to completion when it requires explicit confirmation and pins the destination workflow revision. Verify the destination's route to completion and required gates before counting that route. Reject missing or unverified destinations, cycles without a completion path, unreachable required checks and implicit approval. Canceling a handoff keeps the current workflow. Confirming it records the transition and outstanding checks. Only the destination's verified completion can satisfy a delivery dependency.

## SPEC-PROTO-001 · Proposed revision 3

Apply these edits to [manual prototyping](../../docs/specs/prototyping.md) at revision 2.

### REQ-PROTO-005

Replace the sentence about reopening with the following.

> Abandonment ends the current experiment visit. Explicit reopening starts another manual visit, retaining the ticket ID, prior decisions and evidence. Reopening never counts as delivery. Folder cleanup and branch deletion remain separate decisions.

### REQ-PROTO-006

Append after the normal workflow paragraph.

> Before a handoff, show the selected changes, pinned destination and checks to repeat. Require a verified completion path and explicit confirmation. Preserve the same ticket ID and history. The handoff leaves delivery pending. Recheck requirements, changes, tests, independent review and human approval on the final candidate.

## Workflow and test impact

The [prototype@2 draft](prototype-draft.yaml) makes abandonment terminal within a visit. The separate reopen operation starts at Trial. The proposed limits match [standard-sdd@4](../../workflow.yaml). The limits and field names are review inputs. No activation or migration occurs by saving this draft.

| Exercise | Required result |
|---|---|
| Start a manual trial, record edits, abandon, then attempt an ordinary transition | Preserve all files and history. The abandoned visit has no outgoing edge. |
| Explicitly reopen twice | Only the first command starts a new visit. The ticket ID stays fixed. No delivery is recorded. |
| Exhaust the per-visit transition limit | Pause for human intervention. No implicit reopen, handoff or delivery. |
| Remove the destination, change its pin, break a required gate or introduce an exitless cycle | Block activation and show the affected handoff. |
| Cancel a handoff, then explicitly confirm a verified one | Cancel returns to Trial. Confirm enters the pinned standard workflow with all required checks pending. |
| Keep a ticket on prototype@1 while editing a draft | Its pin and history stay unchanged until a separate reviewed migration. |

On publication, review DV-202, DV-204, DV-218 and DV-276 and the corresponding AG cases against the new spec revisions. Review the DV-026 and DV-029 tracking links. Recheck all dependent pins before regenerating the index and matrix. Exercise MT-GRAPH-003, MT-GRAPH-004, MT-PROTO-004 and MT-PROTO-005. Retain the previous independent results on their original source and knowledge revisions.
