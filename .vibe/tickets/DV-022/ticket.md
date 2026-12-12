---
schema_version: 1
id: DV-022
title: Coordinate multiple projects
kind: epic
type: feature
parent: null
depends_on: []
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
- SPEC-DV-001
- SPEC-ROAD-001
requirements:
- DV-STORE-04
- REQ-ROAD-022
tests:
- MT-ROAD-022
- MT-STORE-004
deliverable: Cross-project milestone and readiness summary
children:
- DV-266
- DV-267
agentic_tests:
- AG-266
- AG-267
spec_revisions:
  SPEC-DV-001: 5
  SPEC-ROAD-001: 2
execution: track
---

# Coordinate multiple projects

Combine independent repository releases into one product milestone. Keep each component’s candidate and evidence separate.

## Acceptance criteria

Mark firmware and mobile ready but leave the backend blocked. Keep the overall milestone blocked and show the missing dependency.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
