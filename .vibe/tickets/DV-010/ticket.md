---
schema_version: 1
id: DV-010
title: Measure time in each stage
kind: task
type: feature
parent: null
depends_on:
- DV-224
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-010
tests:
- MT-ROAD-010
deliverable: Flow report with per-visit history
agentic_tests:
- AG-010
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Measure time in each stage

Measure lead time, cycle time, wait time and rework using dated ticket visits. Count each shipped task once.

## Acceptance criteria

Send a task back to development twice. Verify the two returns, separate machine and human waits and count a single delivery.
