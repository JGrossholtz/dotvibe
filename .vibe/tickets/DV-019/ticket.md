---
schema_version: 1
id: DV-019
title: Show roadmap dependencies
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
- REQ-ROAD-019
tests:
- MT-ROAD-019
deliverable: Dependency timeline with milestone warnings
agentic_tests:
- AG-019
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Show roadmap dependencies

Display milestones and dependencies on a timeline, separating start dates, target dates and delivery events.

## Acceptance criteria

Delay a prerequisite past a milestone. Show the risk and affected tickets without changing committed dates.
