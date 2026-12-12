---
schema_version: 1
id: DV-018
title: Offer optional work cycles
kind: task
type: feature
parent: null
depends_on:
- DV-274
- DV-275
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
- REQ-ROAD-018
tests:
- MT-ROAD-018
deliverable: Optional cycle board and retrospective
agentic_tests:
- AG-018
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Offer optional work cycles

Support a time-boxed cycle with a goal, start, end and outcome while preserving the independent release target of each ticket.

## Acceptance criteria

Carry unfinished work into a second cycle without changing its release. Find the same release across three cycles.
