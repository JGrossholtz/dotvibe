---
schema_version: 1
id: DV-030
title: Run local agents and take over work
kind: epic
type: feature
parent: null
depends_on: []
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
- SPEC-DV-001
requirements:
- DV-WRK-02
- DV-NFR-02
- DV-NFR-04
- DV-AGT-01
- DV-AGT-02
- DV-UI-03
- DV-FLOW-03
- DV-FLOW-05
- DV-NFR-05
- DV-AGT-03
- DV-AGT-04
- DV-SDD-03
tests:
- AT-05
- AT-06
- AT-07
- AT-08
- AT-09
- AT-11
- AT-12
- MT-LOT-042
deliverable: Runner adapters, worker selection and manual takeover controls
children:
- DV-221
- DV-222
- DV-223
- DV-224
- DV-225
- DV-245
agentic_tests:
- AG-221
- AG-222
- AG-223
- AG-224
- AG-225
- AG-245
spec_revisions:
  SPEC-DV-001: 5
execution: track
---

# Run local agents and take over work

Launch a configured runner on one eligible worker. Pause it for an interactive handoff and require independent human review before integration.

## Acceptance criteria

Use the same ticket in headless and interactive modes with no concurrent writer. Recover after interruption and preserve the decision history.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
