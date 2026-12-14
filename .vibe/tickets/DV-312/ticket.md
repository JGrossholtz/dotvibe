---
schema_version: 1
id: DV-312
title: Show stage changes as separators in the ticket discussion
kind: task
type: feature
parent: null
depends_on:
- DV-307
- DV-309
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
  work_branch: dotvibe/DV-312
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-UI-01
tests:
- AT-12
deliverable: Show a stage entry between earlier messages and the next agent's work, including a return
  to a previous stage.
agentic_tests:
- AG-312
execution: implement
---

# Show stage changes as separators in the ticket discussion

Show a stage entry between earlier messages and the next agent's work, including a return to a previous stage.

Reuse recorded visit history and preserve author messages. Restarting or refreshing the viewer must not duplicate a stage entry.

## Acceptance criteria

A stage divider appears when the ticket changes stage, before the next stage's messages. Returning to an earlier stage adds another divider.

## Functional check

- Approve the Spec proposal and find the Architecture divider between the approval and the designer's next message.
- Return to Development after Human validation and verify a new divider for Development.
- Reload and compare the stage entry order.

Retain evidence as specified by [AG-312](../../tests/agentic/AG-312.yaml).
