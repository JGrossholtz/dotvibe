---
schema_version: 1
id: DV-272
title: Freeze a test campaign and its configurations
kind: task
type: feature
parent: DV-013
depends_on:
- DV-274
- DV-275
- DV-239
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
- REQ-ROAD-013
tests:
- MT-ROAD-013
deliverable: 'Reproducible evidence: Frozen case IDs, revisions and configuration matrix.'
agentic_tests:
- AG-272
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Freeze a test campaign and its configurations

Select unit and manual checks for boards A and B. Freeze the set, edit a source procedure and reopen the campaign.

## Acceptance criteria

The initial revision and board matrix are immutable. Changes create a new revision or a rerun requirement.

## Evidence to retain

Frozen case IDs, revisions and configuration matrix.
