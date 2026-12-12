---
schema_version: 1
id: DV-105
title: Evaluate automatic worker selection
kind: task
type: feature
parent: null
depends_on:
- DV-253
- DV-254
- DV-255
- DV-012
target_version: VER-004
priority: P3
stage: backlog
status: exploratory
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
- DV-WRK-05
tests:
- MT-LOT-045
deliverable: Decision on distributed claims and routing
agentic_tests:
- AG-105
spec_revisions:
  SPEC-DV-001: 5
execution: investigate
---

# Evaluate automatic worker selection

Compare explicit assignment with dispatch using eligibility, capabilities and load. Define lease expiry and how a stale owner is fenced off.

## Acceptance criteria

Race two workers, partition one and attempt a stale write. Reject automation if exclusive execution cannot be established. Compare queue times and recovery effort.
