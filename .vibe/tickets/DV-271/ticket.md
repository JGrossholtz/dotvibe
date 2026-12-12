---
schema_version: 1
id: DV-271
title: Measure false positives in spec drift reports
kind: task
type: feature
parent: DV-106
depends_on:
- DV-270
- DV-239
target_version: VER-004
priority: P3
stage: backlog
status: exploratory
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
- SPEC-DV-001
requirements:
- DV-SDD-05
tests:
- MT-LOT-046
deliverable: 'Reproducible evidence: Confusion counts, source revisions and review duration.'
agentic_tests:
- AG-271
spec_revisions:
  SPEC-DV-001: 5
execution: investigate
---

# Measure false positives in spec drift reports

Seed two known inconsistencies and one unrelated refactor. Compare the report with a reviewer-maintained answer key.

## Acceptance criteria

Count correct, missed and spurious findings and record review time. Never apply a suggested correction automatically.

## Evidence to retain

Confusion counts, source revisions and review duration.
