---
schema_version: 1
id: DV-278
title: Start a reviewed specification discussion from a ticket
kind: task
type: feature
parent: DV-039
depends_on:
- DV-209
- DV-227
- DV-228
target_version: VER-001
priority: P0
stage: spec
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-278
  pull_request: null
specs:
- SPEC-CHAT-001
- SPEC-DV-001
requirements:
- REQ-CHAT-001
- REQ-CHAT-003
- REQ-CHAT-005
- DV-TKT-04
- DV-TKT-07
- DV-AGT-02
- DV-WRK-02
tests:
- MT-CHAT-006
deliverable: A visible manual start, an isolated Spec visit and a separate reviewed provider grant in the ticket
agentic_tests:
- AG-278
spec_revisions:
  SPEC-CHAT-001: 1
  SPEC-DV-001: 5
execution: implement
---

# Start a reviewed specification discussion from a ticket

A person opening a long backlog ticket cannot tell how to begin clarification. The worktree command is below the request. The [existing discussion](../DV-227/ticket.md) requires a terminal for the first provider turn.

## Proposed clarification of REQ-CHAT-001 and DV-TKT-04

On December 14, 2026 the owner changed the December 13 scope in [DV-292](../DV-292/ticket.md). Keep the original result attached to its revision and apply the [visit policy](../../docs/arch/adr-30-discussion-access.md) to new discussions. Preserve the current specification pins. In the standard workflow, show **Start specification** near the top of an eligible backlog task. On explicit action, prepare or reuse its isolated branch and worktree, select the local worker and enter Spec. Offer a separate review of the pinned analyst, model, input scope and provider access. Only the authorized local owner can confirm the reviewed discussion. Keep the same ticket open for clarification and approval.

## Acceptance criteria

1. Opening a card has no effect on Git, the workflow or provider. Explain blocked prerequisites. Tracking epics cannot run. A prototype keeps its manual path.
2. Starting prepares exactly one worktree and Spec visit. A retry or reopening the ticket keeps both. Closing the review, commenting or opening another viewer starts zero turns.
3. Before granting access, show the selected worker, analyst, provider, model, linked requirements or their absence, input and instruction sources, access and how answers continue this discussion. Explain missing permission, configuration or eligibility and keep manual work available.
4. Bind the confirmation to the reviewed inputs. Reject stale or altered grants. Retrying a confirmed request returns the same run. Never grant a generic prompt, a different model or a workflow transition.
5. Display progress and the checked question or proposal in the original ticket. Resume once after each matching answer without asking the owner to renew access for a compatible visit. Keep approval a separate human decision on the precise proposal.

## Boundaries

Keep the existing owner CLI and [discussion contract](../../docs/detailed_design/dialogue.md). A specification commit, independent test design, automatic development, arbitrary workflow execution and publishing a profile are separate decisions. No automatic approvals or integration. The [manual check](../../tests/manual/dialogue.md) exercises the path on a disposable project.
