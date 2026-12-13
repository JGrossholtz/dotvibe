---
schema_version: 1
id: DV-233
title: Read nested specifications by stable ID
kind: task
type: feature
parent: DV-033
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
  work_branch: dotvibe/DV-233
  pull_request: null
specs:
- SPEC-DOC-001
- SPEC-DV-001
requirements:
- REQ-DOC-001
- REQ-DOC-002
- DV-SDD-01
tests:
- AT-05
- MT-DOC-001
deliverable: 'Reproducible evidence: Resolved path, hierarchy and revision diff.'
agentic_tests:
- AG-233
spec_revisions:
  SPEC-DOC-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Read nested specifications by stable ID

Move a child specification, reopen its old ID and compare revisions. Attempt a parent cycle.

## Acceptance criteria

Old references resolve to the moved document. The comparison identifies the changed requirement and the cycle is refused.

## Evidence to retain

Resolved path, hierarchy and revision diff.
