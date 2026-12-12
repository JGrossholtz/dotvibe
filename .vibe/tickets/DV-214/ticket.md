---
schema_version: 1
id: DV-214
title: Measure the continuity policy on dotvibe itself
kind: task
type: feature
parent: DV-034
depends_on:
- DV-213
- DV-239
- DV-248
target_version: VER-001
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
- SPEC-CTX-001
requirements:
- REQ-CTX-004
tests:
- MT-CTX-004
deliverable: 'Reproducible evidence: Real candidate, paired run records and independent decision.'
agentic_tests:
- AG-214
spec_revisions:
  SPEC-CTX-001: 3
execution: implement
---

# Measure the continuity policy on dotvibe itself

Use an actual dotvibe change with one failing test. Compare fresh and compatible recovery under the same conditions and request an independent review.

## Acceptance criteria

Record durations, attempts and available usage for both paths. Verify no context transfer to the reviewer. Report unknown usage explicitly.

## Evidence to retain

Real candidate, paired run records and independent decision.
