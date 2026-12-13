---
schema_version: 1
id: DV-231
title: Rank versions and retarget a child
kind: task
type: feature
parent: DV-002
depends_on:
- DV-209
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
  work_branch: dotvibe/DV-231
  pull_request: null
specs:
- SPEC-REL-001
- SPEC-BLG-001
- SPEC-DV-001
requirements:
- REQ-REL-001
- REQ-REL-002
- REQ-BLG-001
- REQ-BLG-002
- DV-TKT-05
tests:
- MT-BLG-001
- MT-BLG-002
- MT-BLG-004
- MT-REL-001
- MT-TKT-005
deliverable: 'Reproducible evidence: Release order, per-version ranks and target history.'
agentic_tests:
- AG-231
spec_revisions:
  SPEC-REL-001: 2
  SPEC-BLG-001: 3
  SPEC-DV-001: 5
execution: implement
---

# Rank versions and retarget a child

Create two versions, reverse their order and move one child to the second version while retaining its Git base.

## Acceptance criteria

The new order persists across reload. The parent shows the split. IDs, prior history and target branch are preserved.

## Evidence to retain

Release order, per-version ranks and target history.
