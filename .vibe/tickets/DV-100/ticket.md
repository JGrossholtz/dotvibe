---
schema_version: 1
id: DV-100
title: Hand off a ticket between workers
kind: epic
type: feature
parent: null
depends_on: []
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
- SPEC-ART-001
requirements:
- DV-INIT-04
- DV-WRK-03
- DV-GH-04
- DV-WRK-04
- REQ-ART-006
tests:
- AT-09
- AT-10
- MT-ART-002
- MT-ART-004
- MT-LOT-040
deliverable: Shared project, worker handoff log and conflict resolution
children:
- DV-253
- DV-254
- DV-255
agentic_tests:
- AG-253
- AG-254
- AG-255
spec_revisions:
  SPEC-DV-001: 5
  SPEC-ART-001: 2
execution: track
---

# Hand off a ticket between workers

Join a project from a second computer. Keep a person responsible for the ticket and select one authorized machine for the active stage. Publish durable messages and show sync status.

## Acceptance criteria

Stop the first writer, publish and acknowledge its last revision, then transfer ownership. Reject a stale update and pause a disconnected handoff. Resume using a checked summary. Never copy provider secrets.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
