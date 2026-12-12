---
schema_version: 1
id: DV-215
title: Load stage modes and reusable profiles
kind: task
type: feature
parent: DV-029
depends_on:
- DV-207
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
  work_branch: dotvibe/DV-215
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-AGP-001
requirements:
- DV-FLOW-01
- DV-FLOW-02
- DV-FLOW-06
- REQ-AGP-001
- REQ-AGP-002
tests:
- AT-06
- MT-AGP-001
- MT-AGP-002
- MT-LOT-042
deliverable: 'Reproducible evidence: Normalized workflow and validation errors.'
agentic_tests:
- AG-215
spec_revisions:
  SPEC-DV-001: 5
  SPEC-AGP-001: 2
execution: implement
---

# Load stage modes and reusable profiles

Declare manual design, assisted implementation and a fix using one profile. Try an unknown profile and an agent on a human gate.

## Acceptance criteria

The valid revision loads with stable profile references. Invalid assignments are rejected before the active revision changes.

## Evidence to retain

Normalized workflow and validation errors.
