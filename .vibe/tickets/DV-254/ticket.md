---
schema_version: 1
id: DV-254
title: Transfer ownership without two active writers
kind: task
type: feature
parent: DV-100
depends_on:
- DV-253
- DV-230
- DV-252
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
- DV-WRK-04
- DV-WRK-03
tests:
- AT-09
- MT-LOT-040
deliverable: 'Reproducible evidence: Acknowledged checkpoint, ownership timeline and stale-write result.'
agentic_tests:
- AG-254
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Transfer ownership without two active writers

With two test machines request takeover while the old writer is offline. Reconnect, stop it, acknowledge its final revision, transfer and submit a late edit.

## Acceptance criteria

Unconfirmed takeover waits. On transfer B starts with an authorized summary. Stale input is refused. No private session handle crosses machines.

## Evidence to retain

Acknowledged checkpoint, ownership timeline and stale-write result.
