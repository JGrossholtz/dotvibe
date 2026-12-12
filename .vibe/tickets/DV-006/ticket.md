---
schema_version: 1
id: DV-006
title: Save views and preview bulk edits
kind: epic
type: feature
parent: null
depends_on: []
target_version: VER-002
priority: P1
stage: backlog
status: planned
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: null
  target_branch: main
  work_branch: null
  pull_request: null
specs:
- SPEC-ROAD-001
requirements:
- REQ-ROAD-006
tests:
- MT-ROAD-006
deliverable: Saved views and a per-ticket bulk operation report
children:
- DV-258
- DV-259
agentic_tests:
- AG-258
- AG-259
spec_revisions:
  SPEC-ROAD-001: 2
execution: track
---

# Save views and preview bulk edits

Save personal or shared filters and preview a change against each ticket revision. Report conflicts without discarding successful changes.

## Acceptance criteria

Move ten tickets to a later release while two have stale revisions. Apply eight changes and show the two conflicts without overwriting them.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
