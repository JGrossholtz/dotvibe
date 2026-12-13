---
schema_version: 1
id: DV-217
title: Edit stages and named exits visually
kind: task
type: feature
parent: DV-029
depends_on:
- DV-215
target_version: VER-001
priority: P1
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
  work_branch: dotvibe/DV-217
  pull_request: null
specs:
- SPEC-UI-001
- SPEC-DV-001
requirements:
- REQ-GRAPH-001
- REQ-GRAPH-002
- DV-FLOW-04
tests:
- AT-06
- MT-GRAPH-001
- MT-GRAPH-002
deliverable: 'Reproducible evidence: Workflow and layout diff plus keyboard action log.'
agentic_tests:
- AG-217
spec_revisions:
  SPEC-UI-001: 5
  SPEC-DV-001: 5
execution: implement
---

# Edit stages and named exits visually

Add and move Test, then connect Passed to Review and Failed to Fix using the keyboard. Save, reload and rename an exit.

## Acceptance criteria

Coordinates and routing survive reload. A duplicate exit is rejected. Moving a stage never rewires it.

## Evidence to retain

Workflow and layout diff plus keyboard action log.
