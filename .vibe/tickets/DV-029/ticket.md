---
schema_version: 1
id: DV-029
title: Build a plan from a specification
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
- SPEC-AGP-001
- SPEC-UI-001
- SPEC-PLAN-001
requirements:
- DV-FLOW-01
- DV-FLOW-02
- DV-FLOW-06
- REQ-AGP-001
- REQ-AGP-002
- REQ-AGP-003
- REQ-AGP-004
- REQ-GRAPH-001
- REQ-GRAPH-002
- DV-FLOW-04
- REQ-GRAPH-003
- REQ-GRAPH-004
- REQ-GRAPH-005
- DV-FLOW-05
- REQ-PLAN-002
- REQ-PLAN-003
- REQ-PLAN-004
- REQ-PLAN-005
- REQ-PLAN-001
- DV-SDD-03
tests:
- AT-05
- AT-06
- MT-AGP-001
- MT-AGP-002
- MT-AGP-003
- MT-AGP-004
- MT-GRAPH-001
- MT-GRAPH-002
- MT-GRAPH-003
- MT-GRAPH-004
- MT-GRAPH-005
- MT-PLAN-001
- MT-PLAN-002
- MT-LOT-042
deliverable: Spec action, reusable agent profiles, workflow editor and dependency planner
children:
- DV-215
- DV-216
- DV-217
- DV-218
- DV-219
- DV-220
agentic_tests:
- AG-215
- AG-216
- AG-217
- AG-218
- AG-219
- AG-220
spec_revisions:
  SPEC-DV-001: 5
  SPEC-AGP-001: 2
  SPEC-UI-001: 5
  SPEC-PLAN-001: 2
execution: track
---

# Build a plan from a specification

Launch an approved spec action, review a proposed epic with dependencies and route tickets by type. Edit the graph, leave design manual, and reuse one Developer profile for both implementation and fixes.

## Acceptance criteria

Reject a ticket dependency cycle. Allow bounded workflow loops with an exit. Simulate a return, a correction and abandonment. Accept the corrected plan twice. Verify one family of tickets and a pinned workflow for each child. Reuse a profile with separate session policies, then switch one step back to manual without changing other steps.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
