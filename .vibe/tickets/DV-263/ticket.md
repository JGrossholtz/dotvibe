---
schema_version: 1
id: DV-263
title: Deduplicate scheduled and manual delivery
kind: task
type: feature
parent: DV-102
depends_on:
- DV-261
- DV-262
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
- REQ-EVT-005
tests:
- MT-EVT-004
deliverable: 'Reproducible evidence: Visit keys, queue history and effect count.'
agentic_tests:
- AG-263
spec_revisions:
  SPEC-EVT-001: 2
execution: implement
---

# Deduplicate scheduled and manual delivery

Crash a sandbox worker after enqueue. Replay the occurrence and double-click a manual confirmation for one visit, then reenter the column.

## Acceptance criteria

Each visit advances at most once per operation. A new visit receives a distinct key. No duplicated downstream effect occurs.

## Evidence to retain

Visit keys, queue history and effect count.
