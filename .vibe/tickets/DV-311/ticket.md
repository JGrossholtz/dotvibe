---
schema_version: 1
id: DV-311
title: Give an epic a pastel color for its Kanban cards
kind: task
type: feature
parent: null
depends_on:
- DV-306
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
  work_branch: dotvibe/DV-311
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-PLAN-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-PLAN-001: 2
requirements:
- DV-UI-01
- REQ-PLAN-002
tests:
- AT-12
- MT-PLAN-001
deliverable: The owner can choose a pastel color when approving an epic. Its backlog and active children
  use that background on the Kanban.
agentic_tests:
- AG-311
execution: implement
---

# Give an epic a pastel color for its Kanban cards

The owner can choose a pastel color when approving an epic. Its backlog and active children use that background on the Kanban.

A stable default provides a color for existing epics. Keep the text label and type badges accessible.

## Acceptance criteria

Linked children share the selected pastel after reload and unrelated tickets keep their normal background.

## Functional check

- Select a color while reviewing an epic proposal and approve it.
- Find both children in Kanban, check their backgrounds, then reload.

Retain evidence as specified by [AG-311](../../tests/agentic/AG-311.yaml).
