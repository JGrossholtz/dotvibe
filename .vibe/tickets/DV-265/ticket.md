---
schema_version: 1
id: DV-265
title: Freeze the delivered manifest and reconcile retries
kind: task
type: feature
parent: DV-032
depends_on:
- DV-264
- DV-249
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
- SPEC-REL-001
- SPEC-EVT-001
- SPEC-SELF-001
requirements:
- REQ-REL-004
- REQ-EVT-005
- REQ-SELF-003
tests:
- MT-REL-002
- MT-EVT-004
- MT-LOT-002
- MT-LOT-003
- MT-LOT-004
- MT-SELF-003
deliverable: 'Reproducible evidence: Immutable manifest, operation key and deployment count.'
agentic_tests:
- AG-265
spec_revisions:
  SPEC-REL-001: 2
  SPEC-EVT-001: 2
  SPEC-SELF-001: 2
execution: implement
---

# Freeze the delivered manifest and reconcile retries

Use an authorized sandbox release with both code and knowledge revisions. Simulate an interrupted deploy acknowledgment and reconcile before retry.

## Acceptance criteria

One recorded deployment points to the exact approved revisions, included tickets, tests and decision. Reconciliation never deploys twice.

## Evidence to retain

Immutable manifest, operation key and deployment count.
