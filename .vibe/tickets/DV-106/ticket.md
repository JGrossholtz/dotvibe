---
schema_version: 1
id: DV-106
title: Evaluate spec drift detection
kind: epic
type: feature
parent: null
depends_on: []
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
- DV-INIT-05
- DV-SDD-05
tests:
- MT-LOT-046
deliverable: Benchmark for proposed docs and drift reports
children:
- DV-270
- DV-271
agentic_tests:
- AG-270
- AG-271
spec_revisions:
  SPEC-DV-001: 5
execution: track
---

# Evaluate spec drift detection

Use reviewed dotvibe requirements to check generated documentation, missing coverage and code drift. Require review of any proposed change.

## Acceptance criteria

Seed known discrepancies, record missed findings and false positives, and compare review time against a manual sample. Preserve all approved baselines.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
