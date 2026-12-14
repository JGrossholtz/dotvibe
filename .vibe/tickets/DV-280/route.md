# One fixed Kanban for a change to the print project

December 13, 2026 · Owner request following [DV-279](../DV-279/revision.md) · Proposed additions to the linked requirements for a local preview

The owner chooses this route. The table includes the December 14 [validation change](../DV-293/validation.md) for version 6 and later, and the [deployment change](../DV-294/deployment.md) for version 7. Version 5 opens Merge directly after passing global tests. Keep one board, one ticket and one isolated branch. Establish each stage result before advancing. Human decisions apply to the exact reviewed content. A test failure or review finding is an input to a correction, never an instruction to waive a check.

| Stage | What the person sees or does | Required result and next step |
|---|---|---|
| Backlog | Open a feature or create another one. Start specification. | Pin the route and prepare one worktree. Enter Spec. |
| Spec | Send a message to the analyst, for example “A5” followed by “Change the margin from 20 mm to 10 mm”. A separate note stays internal. Inspect both affected requirements. | Human approval commits the current changes on the ticket branch. Design reads this revision. |
| Design | Review technical impact, edit responsibilities or contracts and inspect the diagram and changes. | A separate human approval commits the architecture. Test definition receives both revisions. |
| Test definition | Inspect the test author's unit, integration and system cases for this change and their initial results. | Commit test changes before development. Preserve relevant failures on the old code. |
| Development | Inspect focused runs and any test correction. | The developer fixes the implementation until focused checks pass and supplies a worked example with actual before and after images. An inconsistent test needs a separate explained commit and a visible notice. No silent weakening. |
| Review | Inspect independent code and architecture feedback on the actual candidate, including avoidable duplication and coverage gaps. | Each review starts with a fresh read-only context. Send findings back to Design, Test definition or Development. Approval advances to Global tests. |
| Global tests | See the entire sample suite run on the reviewed candidate. | A failure returns to Development. A pass opens Human validation. |
| Human validation | Ask the same developer about the behavior. Compare images and try the tested version. | Return findings to Development or explicitly accept the exact evidence to open Merge. |
| Merge | Compare inputs, candidate, checks and target. Optionally request a simpler calculation while it is still duplicated. | A revision returns to Development for another pass through checks and review. Explicit human approval fast-forwards only the verified local target. |
| Deploy | Review each script, destination and exact revision. | Separate human confirmation runs the plan, pushes to a local bare Git repository and verifies the destination before Done. Versions 5 and 6 retain their original direct push. |

## Proposed requirement deltas

- Extend DV-FLOW-01, DV-FLOW-03, DV-FLOW-05 and DV-FLOW-06 with the table above. A Kanban column corresponds to a real stage. Mode, permitted destinations and exit conditions are explicit. Pause for a decision on ambiguity, exhausted retries, missing evidence or uncertain effects. Keep full project-defined actions and policies for later.
- Apply the [Spec and Design proposal](../DV-279/revision.md) to REQ-CHAT-001, REQ-CHAT-005, DV-SDD-04, REQ-ARC-001 and REQ-ARC-003. The print example only needs its block and interface view. A project can require other diagrams. No unrelated UML editor is needed here.
- Extend DV-SDD-02 and REQ-TRC-004. Derive tests from both reviewed inputs, separate the test author from the developer and distinguish focused checks from a fresh full run. Display failed checks alongside later passes. Test changes by the developer require a separate explanation and commit. Give the developer no permission to edit acceptance criteria.
- Apply REQ-AGP-003 and REQ-CTX-001 through REQ-CTX-003. Give a returning author the finding and changed inputs in the same compatible role context. Retain the original evidence. Revisit downstream checks even when the new fix looks small. Any changed design needs human review. Exclude author conversations and desired verdicts from review.
- Apply DV-NFR-05 and REQ-TRC-001, REQ-TRC-003 and REQ-TRC-004. Distinguish application of a ticket change from acceptance, integration and deployment of dotvibe itself. Keep both final gates manual in this preview. Never infer authorization from a branch, a test result or a browser refresh.

## Independently usable increments

1. [DV-280](ticket.md) ends at Test definition with two local commits to inspect. Try a correction, a note, stale approval and a restart.
2. [DV-281](../DV-281/ticket.md) ends at Review with real focused results and inspectable tests and implementation. Try a contradictory expectation.
3. [DV-282](../DV-282/ticket.md) ends at Merge. Exercise a design return, missing coverage, a code finding and a regression. Verify each new review.
4. [DV-283](../DV-283/ticket.md) ends at Done with independent Git evidence. Try both human decisions and start a second ticket on the updated baseline.
5. [DV-284](../DV-284/ticket.md) follows the second request. Check that the first turn uses the ticket, an unchanged interface survives and the optional Merge return starts a fresh review after Development.
6. [DV-285](../DV-285/ticket.md) follows the cross-tab check. Inspect proposals and commits from the ticket, observe live and pinned versions in Specs and find the next task from there.
7. [DV-286](../DV-286/ticket.md) follows the history comparison. Open the recorded local Spec decision from the exact revision in the owner tab.

This preview adds an explicitly isolated way to try the route. It changes no active requirement, workflow or existing ticket pin in dotvibe. Rule-based local agents are limited to the print project. Their results cannot establish provider performance or acceptance. The [technical proposal](../../docs/arch/adr-28-print-workflow.md) describes the boundaries.

## Ticket presentation update

[DV-287](../DV-287/ticket.md) narrows the proposed ticket view after owner feedback. Show the request, ongoing activity and one conversation. Open proposed changes and the decision in a separate review window. Preserve the draft on return and disable approval when a proposal changes. Keep earlier commits, checks and worktree information in History. Put the stage overview on the board. The order and review requirements above remain in effect.
