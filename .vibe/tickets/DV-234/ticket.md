---
schema_version: 1
id: DV-234
title: Navigate from the system map to an interface
kind: task
type: feature
parent: DV-033
depends_on:
- DV-233
target_version: VER-001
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
- SPEC-ARC-001
requirements:
- REQ-ARC-001
- REQ-ARC-002
- REQ-ARC-003
tests:
- MT-ARC-001
deliverable: 'Reproducible evidence: Endpoint IDs, contract fields and keyboard route.'
agentic_tests:
- AG-234
spec_revisions:
  SPEC-ARC-001: 2
execution: implement
---

# Navigate from the system map to an interface

Using the keyboard expand the daemon, select IF-04, inspect both endpoints and return to the parent map.

## Acceptance criteria

Each block has a description. Contract direction, protocol, payload, failure and revision are accessible. Navigation preserves the selection.

## Evidence to retain

Endpoint IDs, contract fields and keyboard route.
