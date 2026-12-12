---
schema_version: 1
id: DV-253
title: Join a second machine and synchronize records
kind: task
type: feature
parent: DV-100
depends_on:
- DV-251
- DV-208
target_version: VER-002
priority: P0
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
- SPEC-DV-001
requirements:
- DV-INIT-04
- DV-WRK-03
- DV-GH-04
tests:
- AT-09
- AT-10
- MT-LOT-040
deliverable: 'Reproducible evidence: Knowledge commits, identity mapping and conflict log.'
agentic_tests:
- AG-253
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Join a second machine and synchronize records

Join the project from a second test computer. Publish a message and assignment on A, fetch on B, edit both copies and reconnect.

## Acceptance criteria

Both machines see the original message once. Last sync, stale state and conflicts are visible. Human assignment does not select a machine.

## Evidence to retain

Knowledge commits, identity mapping and conflict log.
