---
schema_version: 1
id: DV-287
title: Open the ticket as a conversation and review changes separately
kind: task
type: feature
parent: null
depends_on:
- DV-286
target_version: VER-001
priority: P0
stage: dev
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-287
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-CHAT-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-CHAT-001: 1
requirements:
- DV-TKT-02
- DV-TKT-07
- DV-FLOW-03
- DV-UI-02
- REQ-CHAT-001
- REQ-CHAT-005
tests:
- AT-04
- AT-06
- AT-12
- MT-CHAT-001
- MT-CHAT-005
deliverable: Follow the current agent, reply and review a specific change without navigating the workflow
  inside the ticket.
agentic_tests:
- AG-287
execution: implement
---

# Open the ticket as a conversation and review changes separately

Follow the current agent, reply and review a specific change without navigating the workflow inside the ticket.

The owner found the preview crowded and specific to the paper example. Propose a narrower presentation of [the viewer](../../docs/specs/viewer.md#3-ticket-conversation) on the [fixed route](../DV-280/route.md). Keep the context pane on demand and the workflow on the board. Preserve the existing stage rules. Real agents require a separate exercise.

## Acceptance criteria

The larger ticket shows one chronological conversation with the current stage, identity, activity and the next relevant action. It has no stage ribbon, paper illustration, exercise form or inline patch. Other views keep the workflow, test evidence, workspace, commits and decisions reachable. Reviewing a change requires a separate window. Opening, closing or receiving a newer proposal never approves anything.

## Functional check

- Open the board and its route. Open a ticket on desktop, at 881 px and on a phone. Check the request, chat, identity, reply and current action without a page refresh or horizontal scrolling. Try the keyboard and a second tab.
- Send a request, preserve a draft and add an internal note. Open the diff separately. Correct the proposal in another tab. Check the current decision against the stale one, close with Escape and review the new proposal. Compare Git refs.
- Use synthetic decisions in the isolated sample. Check a design edit, commits, messages, separate review and test evidence through local integration and local delivery. Verify unchanged approval boundaries and the original workflow pin.

Retain the observations listed in [AG-287](../../tests/agentic/AG-287.yaml).
