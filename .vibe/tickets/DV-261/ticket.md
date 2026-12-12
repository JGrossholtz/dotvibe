---
schema_version: 1
id: DV-261
title: Preview and confirm a manual event
kind: task
type: feature
parent: DV-102
depends_on:
- DV-260
target_version: VER-003
priority: P2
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
- SPEC-EVT-001
- SPEC-DV-001
requirements:
- REQ-EVT-003
- DV-FLOW-03
tests:
- AT-06
- MT-EVT-003
- MT-LOT-042
deliverable: 'Reproducible evidence: Preview digest, card revisions and transition count.'
agentic_tests:
- AG-261
spec_revisions:
  SPEC-EVT-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Preview and confirm a manual event

Simulate a manual event and change a selected card before confirming. Rebuild the preview and obtain valid confirmation.

## Acceptance criteria

Simulation writes nothing. The old selection is rejected and only the newly confirmed set can advance.

## Evidence to retain

Preview digest, card revisions and transition count.
