---
schema_version: 1
id: DV-004
title: Define forms by ticket type
kind: task
type: feature
parent: null
depends_on:
- DV-219
target_version: VER-002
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-004
tests:
- MT-ROAD-004
deliverable: Versioned form definitions and step validation
agentic_tests:
- AG-004
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Define forms by ticket type

Configure required fields and allowed values by type and workflow step. Store severity separately from work priority.

## Acceptance criteria

Enter an incomplete bug. Block development until the affected version, hardware and reproduction steps are supplied or an exception is recorded.
