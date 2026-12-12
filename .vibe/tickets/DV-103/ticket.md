---
schema_version: 1
id: DV-103
title: Evaluate live mobile and hosted viewing
kind: task
type: feature
parent: null
depends_on:
- DV-253
- DV-254
- DV-255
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
- DV-GH-05
tests:
- AT-15
- MT-LOT-043
deliverable: Decision on an optional live relay
agentic_tests:
- AG-103
spec_revisions:
  SPEC-DV-001: 5
execution: investigate
---

# Evaluate live mobile and hosted viewing

Compare a read-only mobile view of published Git state with authenticated live updates. Start with a read-only relay and assess remote actions separately.

## Acceptance criteria

Disconnect a worker, revoke access and reconnect. Measure freshness and bandwidth. Record whether the benefit justifies the infrastructure and privacy cost.
