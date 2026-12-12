---
schema_version: 1
id: DV-256
title: Find a local expert by component and skill
kind: task
type: feature
parent: DV-036
depends_on:
- DV-254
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
- SPEC-EXP-001
requirements:
- REQ-EXP-001
tests:
- MT-EXP-001
deliverable: 'Reproducible evidence: Match list and runner counts.'
agentic_tests:
- AG-256
spec_revisions:
  SPEC-EXP-001: 1
execution: implement
---

# Find a local expert by component and skill

Register two matching experts for Git and filter by block, capability and permission.

## Acceptance criteria

The eligible choices are visible with their scopes. Discovery never starts a consultation or changes ticket ownership.

## Evidence to retain

Match list and runner counts.
