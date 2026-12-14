---
schema_version: 1
id: DV-304
title: Identify the current stage and assigned agent in ticket details
kind: task
type: feature
parent: null
depends_on:
- DV-295
- DV-297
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
  work_branch: dotvibe/DV-304
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-UI-01
tests:
- AT-12
deliverable: Show a prominent current stage and the assigned agent with details accessible by mouse, keyboard,
  and touch.
agentic_tests:
- AG-304
execution: implement
---

# Identify the current stage and assigned agent in ticket details

Show a prominent current stage and the assigned agent with details accessible by mouse, keyboard, and touch.

The shortened ticket reference identifies the card. Show its full ID on inspection and clarify the Awaiting review status.

## Acceptance criteria

The ticket identifies its current stage and assigned agent. The model, runner, effective effort, and session policy are inspectable without leaving the ticket.

## Functional check

- Open a Spec ticket and inspect its heading, short ID, and assigned agent using pointer and keyboard.
- Open a stage with no assigned agent and verify the stage still appears. Repeat at a narrow viewport.

Retain evidence as specified by [AG-304](../../tests/agentic/AG-304.yaml).
