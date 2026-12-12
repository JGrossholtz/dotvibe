---
schema_version: 1
id: DV-258
title: Save private and shared filters
kind: task
type: feature
parent: DV-006
depends_on:
- DV-232
- DV-251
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
- REQ-ROAD-006
tests:
- MT-ROAD-006
deliverable: 'Reproducible evidence: Visible view IDs, members and result ordering.'
agentic_tests:
- AG-258
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Save private and shared filters

Save a personal search and a shared view, then switch users and change assignment.

## Acceptance criteria

The private view is hidden from the second user. The shared filter recomputes against current records without changing ranks.

## Evidence to retain

Visible view IDs, members and result ordering.
