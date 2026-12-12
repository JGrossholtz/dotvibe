---
schema_version: 1
id: DV-020
title: Track time and cost
kind: task
type: feature
parent: null
depends_on:
- DV-010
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
- REQ-ROAD-020
tests:
- MT-ROAD-020
deliverable: Cost and utilization ledger
agentic_tests:
- AG-020
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Track time and cost

Track human effort, worker occupancy, hardware use and observed or estimated provider costs. Explain missing prices.

## Acceptance criteria

Run two agents in parallel for one hour. Show two agent-hours, one elapsed hour and an unknown cost for an unallocated subscription.
