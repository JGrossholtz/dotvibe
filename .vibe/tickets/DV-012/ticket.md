---
schema_version: 1
id: DV-012
title: Plan capacity by resource
kind: task
type: feature
parent: null
depends_on:
- DV-009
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
- REQ-ROAD-012
tests:
- MT-ROAD-012
deliverable: Capacity view with a bottleneck breakdown
agentic_tests:
- AG-012
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Plan capacity by resource

Estimate developer review time, worker capacity and exclusive hardware access separately. Expose assumptions about parallelism and remaining time.

## Acceptance criteria

Plan six two-hour board tests with one eight-hour bench window. Show a four-hour shortfall even with idle agent capacity.
