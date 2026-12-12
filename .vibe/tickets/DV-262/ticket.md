---
schema_version: 1
id: DV-262
title: Recover a missed event across clock changes
kind: task
type: feature
parent: DV-102
depends_on:
- DV-260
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
- SPEC-EVT-001
requirements:
- REQ-EVT-004
tests:
- UT-EVT-002
- MT-EVT-004
deliverable: 'Reproducible evidence: UTC instants and catch-up decisions.'
agentic_tests:
- AG-262
spec_revisions:
  SPEC-EVT-001: 2
execution: implement
---

# Recover a missed event across clock changes

Schedule 02:30 Europe/Paris on March 28 and October 31, 2027. Simulate downtime and test confirm, skip and latest-only policies.

## Acceptance criteria

Spring yields no occurrence and autumn uses the first instant only. No offline execution occurs. The default asks before catch-up.

## Evidence to retain

UTC instants and catch-up decisions.
