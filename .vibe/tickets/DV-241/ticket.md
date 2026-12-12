---
schema_version: 1
id: DV-241
title: Expire artifacts without losing test history
kind: task
type: feature
parent: DV-031
depends_on:
- DV-240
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
- SPEC-ART-001
requirements:
- REQ-ART-004
- REQ-ART-005
tests:
- MT-ART-003
- MT-ART-004
deliverable: 'Reproducible evidence: Simulated clock, retention events and remaining hashes.'
agentic_tests:
- AG-241
spec_revisions:
  SPEC-ART-001: 2
execution: implement
---

# Expire artifacts without losing test history

Set distinct success and failure lifetimes. Advance the clock, extend one item and simulate an unsuccessful deletion before retry.

## Acceptance criteria

Only eligible content expires. Failed purges are reported and retried. Verdicts and expiry reasons remain readable. Missing required proof reopens review.

## Evidence to retain

Simulated clock, retention events and remaining hashes.
