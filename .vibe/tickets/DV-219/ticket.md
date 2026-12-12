---
schema_version: 1
id: DV-219
title: Approve epic decomposition once and pin child routes
kind: task
type: feature
parent: DV-029
depends_on:
- DV-215
- DV-209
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
requirements:
- REQ-PLAN-002
- REQ-PLAN-003
- REQ-PLAN-004
- REQ-PLAN-005
tests:
- MT-PLAN-001
- MT-PLAN-002
deliverable: 'Reproducible evidence: Proposal revisions, graph and resulting ticket IDs.'
agentic_tests:
- AG-219
spec_revisions:
  SPEC-PLAN-001: 2
execution: implement
---

# Approve epic decomposition once and pin child routes

Propose a bug and a feature under one epic. Try a dependency cycle, a stale approval and two identical valid submissions.

## Acceptance criteria

No partial children appear on rejected requests. One epic and two uniquely identified children remain. Routes and targets follow the reviewed plan.

## Evidence to retain

Proposal revisions, graph and resulting ticket IDs.
