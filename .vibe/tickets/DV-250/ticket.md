---
schema_version: 1
id: DV-250
title: Run the failure and correction loop
kind: task
type: feature
parent: DV-031
depends_on:
- DV-239
- DV-224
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
  work_branch: dotvibe/DV-250
  pull_request: null
specs:
- SPEC-TRC-001
- SPEC-DV-001
requirements:
- REQ-TRC-004
- DV-FLOW-05
tests:
- AT-06
- MT-TRC-003
deliverable: 'Reproducible evidence: Commands, exit codes, SHAs and ordered visit IDs.'
agentic_tests:
- AG-250
spec_revisions:
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Run the failure and correction loop

Run a deterministic failing check, apply a fixture correction and rerun. Replay the original failure event after success.

## Acceptance criteria

Both results remain linked to their actual revisions. Routing returns once to Fix and the late event cannot regress the current visit.

## Evidence to retain

Commands, exit codes, SHAs and ordered visit IDs.
