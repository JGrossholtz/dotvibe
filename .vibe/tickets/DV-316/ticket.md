---
schema_version: 1
id: DV-316
title: Show the parent epic and its color in the ticket header
kind: task
type: feature
parent: null
depends_on:
- DV-311
- DV-312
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
  work_branch: dotvibe/DV-316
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
deliverable: Match the ticket header to its Kanban epic color and show the parent epic by name.
agentic_tests:
- AG-316
execution: implement
---

# Show the parent epic and its color in the ticket header

The owner should be able to identify the parent epic when the ticket dialog covers the Kanban.

## Acceptance criteria

In both ticket viewers, a child ticket displays its parent epic name and uses the same pastel color as its Kanban card across the header. The rest of the ticket uses its regular colors. An unrelated ticket has a neutral header with no epic label. The header fits a narrow viewport.

See [AG-316](../../tests/agentic/AG-316.yaml) for the browser check.
