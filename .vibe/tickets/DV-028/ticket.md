---
schema_version: 1
id: DV-028
title: Set up a local project and worker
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
- DV-INIT-01
- DV-INIT-02
- DV-INIT-03
- DV-STORE-01
- DV-STORE-02
- DV-STORE-03
- DV-SDD-01
- DV-SDD-02
- DV-WRK-01
- DV-NFR-01
- DV-NFR-03
tests:
- AT-01
- AT-02
- AT-05
- AT-09
- AT-11
deliverable: Setup, doctor and local worker profile
children:
- DV-206
- DV-207
- DV-318
- DV-208
agentic_tests:
- AG-206
- AG-207
- AG-318
- AG-208
spec_revisions:
  SPEC-DV-001: 5
execution: track
---

# Set up a local project and worker

Initialize dotvibe in any supported storage mode. Detect the required tools, show paths, and diagnose missing capabilities without touching unrelated files.

## Acceptance criteria

Repeat setup in embedded, external Git and external local modes. Preserve existing files and show which tools can run on this worker.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
