---
schema_version: 1
id: DV-239
title: Distinguish linked tests from current validation
kind: task
type: feature
parent: DV-031
depends_on:
- DV-237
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
  work_branch: dotvibe/DV-239
  pull_request: null
specs:
- SPEC-TRC-001
- SPEC-DV-001
requirements:
- REQ-TRC-004
- REQ-TRC-005
- DV-SDD-02
tests:
- AT-05
- MT-TRC-003
deliverable: 'Reproducible evidence: Per-requirement matrix and tested revisions.'
agentic_tests:
- AG-239
spec_revisions:
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Distinguish linked tests from current validation

Register a unit, manual and agentic case. Record one failure, one current pass and one missing result. Change the tested contract.

## Acceptance criteria

Definitions and prior results remain readable. The current pass becomes stale. Unrun, failed and stale remain distinct and block validation.

## Evidence to retain

Per-requirement matrix and tested revisions.
