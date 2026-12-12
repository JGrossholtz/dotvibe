---
schema_version: 1
id: DV-220
title: Launch a spec action from the documentation tree
kind: task
type: feature
parent: DV-029
depends_on:
- DV-223
- DV-235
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
- SPEC-PLAN-001
- SPEC-DV-001
requirements:
- REQ-PLAN-001
- DV-SDD-03
tests:
- AT-05
- MT-PLAN-001
deliverable: 'Reproducible evidence: Action list, permitted context references and diff.'
agentic_tests:
- AG-220
spec_revisions:
  SPEC-PLAN-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Launch a spec action from the documentation tree

Select Define on a child specification with one approved profile and one disabled profile. Inspect the proposed change then cancel.

## Acceptance criteria

Only the approved profile can run. It sees the selected parent and relevant context. A diff is available without a new ticket or baseline change.

## Evidence to retain

Action list, permitted context references and diff.
