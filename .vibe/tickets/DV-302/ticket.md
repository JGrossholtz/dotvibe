---
schema_version: 1
id: DV-302
title: Abandon a ticket from its detail and keep it on the board
kind: task
type: feature
parent: null
depends_on:
- DV-209
- DV-295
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
  work_branch: dotvibe/DV-302
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-TKT-01
- DV-UI-01
tests:
- AT-03
- AT-12
deliverable: The local owner can move an unfinished ticket to a visible Abandoned lane while preserving
  its work.
agentic_tests:
- AG-302
execution: implement
---

# Abandon a ticket from its detail and keep it on the board

The local owner can move an unfinished ticket to a visible Abandoned lane while preserving its work.

An active operation must finish or stop before abandonment. Prototype trials keep their existing explicit reopen procedure.

## Acceptance criteria

Cancel preserves the ticket. Confirmation records the reason and moves the ticket to Abandoned across restart. Git work and prior discussion remain available.

## Functional check

- Open a backlog ticket, cancel abandonment, then confirm and reload the board.
- Abandon a started ticket with a dirty worktree. Compare the branch, file, and history, restart the worker, and try to advance the ticket.

Retain evidence as specified by [AG-302](../../tests/agentic/AG-302.yaml).
