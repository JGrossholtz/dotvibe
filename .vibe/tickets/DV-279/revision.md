# From a requirement change to a reviewed technical design

[DV-279](ticket.md) · Proposed wording for review · December 13, 2026

## Owner decisions

The project owner defines the stages and their order. Use one fixed workflow for now. Keep Design after Spec for every ticket on this route. The existing workflow points from Design to Dev. This discussion decides only which inputs the next stage receives. Separate Kanban boards per workflow remain a possible future view.

| Stage | Input | Work | Required output |
|---|---|---|---|
| Spec | Ticket, current requirements and discussion | The Spec agent clarifies the request and revises one combined diff across the affected specifications. | The human reviews the exact diff. A successful local commit on the ticket branch records the approved requirements. |
| Design | That Spec commit and its diff, with the current architecture and relevant code | The Design agent assesses technical impact, explains decisions and updates affected architecture records and diagrams. | The human reviews the resulting changes. A second local commit records the design against the first commit. |
| Following stage | Both verified commits, their individual diffs, decisions and links | Use the requirements and their technical consequences together. | Determined by the owner-defined stage. |

Human approval is an exit condition for each of the two stages in the proposed workflow. The agent assignment determines who prepares the work. A future project may make human review configurable per stage, subject to applicable project rules. This draft grants no waiver.

## Proposed changes to the requirements

### Let the conversation revise the proposed diff

Extend [REQ-CHAT-001 and REQ-CHAT-005](../../docs/specs/dialogue.md) and [REQ-DOC-004](../../docs/specs/documentation.md). While reviewing the draft, a person can continue the same chat without a pending question or a separate request to reopen the discussion. Make the intended recipient clear before sending. Keep a distinct way to post a ticket comment without waking the agent. Show which comments a later turn may include. Respect the approved input scope and remaining turns.

An amendment makes the affected draft unavailable for approval until the agent has addressed it. Preserve the earlier wording. Show affected files, stable requirement IDs, additions, removals and changed text together. Ask about conflicts before changing an existing rule. A single explicit approval applies to the exact complete diff. Commit only those approved changes. A successful commit satisfies the Spec exit and supplies the Design input.

### Review architecture in context

Extend [REQ-ARC-001 through REQ-ARC-005](../../docs/specs/architecture-view.md). Start from the approved changes and identify affected blocks, dependencies, interface consumers, compatibility risks and tests to revisit. Distinguish verified impact from uncertainty. Explain alternatives when a technical decision is needed. A change to product intent goes back for specification review.

Let the reviewer explore and edit the proposed blocks and interfaces. Show nested responsibilities, direction, operations, data, failure behavior and links to requirements. Keep the visual view and its editable source consistent. Show a before-and-after comparison and preserve IDs. Moving a block on screen leaves the contract unchanged.

Update only relevant diagrams. A project may use a UML class diagram to explain types, a sequence diagram to explain interactions, or its existing notation. Allow review of the proposed source and rendered changes together. An edit by either participant requires a fresh review of the resulting diff. Design produces no implementation code.

### Hand off both revisions

Extend [DV-FLOW-01, DV-FLOW-03 and DV-FLOW-06](../../docs/specs/product.md) and [REQ-TRC-001](../../docs/specs/traceability.md). The worker verifies the baseline, reviewed files, ticket, workflow revision and authorization before committing. Link each commit to the ticket and affected specifications and requirements. Record the Spec commit used by Design. On approval, create the Design commit on the same ticket branch. Verify that the Design revision includes that exact Spec revision and that both approvals remain current before handing off.

Rejection or stale input keeps the stage open. An amended Spec invalidates dependent Design work until reassessed. A failed commit blocks the transition. After a lost response, reconcile the branch and recorded decision before retrying. Reuse an existing verified commit and apply the transition at most once. Leave an uncertain outcome blocked for inspection.

The two commits are local candidates. The release baseline still follows DV-SDD-04. Neither commit implies a push, merge, release or authority to use a provider. Preserve [workflow and profile pins](../../docs/specs/agent-profiles.md) until explicit migration.

## Example for a future product check

A print project has a 20 mm minimum margin and a validator that enforces it. The owner selects A5 and asks in the chat to reduce the minimum to 10 mm. The Spec agent flags the existing constraint and shows the layout and validation requirements together. After a correction, approving the old 20 mm proposal must fail. Reviewing and committing the final diff produces **S**.

The Design agent examines **S**, traces the page settings block to the renderer and validator, and revises their shared margin contract. The reviewer edits the proposed contract and inspects the updated diagram. A rejected or superseded draft yields no Design commit. Approval of the revised diff produces **D**. Opening the following stage shows both the requirement change in **S** and its technical impact in **D**, even after restart.

## Open detail

If the analysis finds no architecture change, the proposed Design commit contains a short impact note explaining which blocks and interfaces were checked and why existing contracts suffice. The owner would still review that conclusion. This is a suggested handling of the edge case, pending feedback.

## Scope of this proposal

The current [workflow](../../workflow.yaml), [turn permissions](../../docs/arch/adr-27-spec-viewer.md) and [documentation decisions](../../docs/arch/adr-24-documentation.md) remain in force. The proposed behavior concerns the Git-backed ticket branch. A project whose knowledge has no Git history needs a separate decision on equivalent evidence. Keep independent test design and any additional boards outside this decision.
