---
schema_version: 1
id: DV-267
title: Compute readiness across multiple repositories
kind: task
type: feature
parent: DV-022
depends_on:
- DV-266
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
- REQ-ROAD-022
tests:
- MT-ROAD-022
deliverable: 'Reproducible evidence: Component manifests, candidate revisions and milestone status.'
agentic_tests:
- AG-267
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Compute readiness across multiple repositories

Group firmware, mobile and backend releases. Block the backend, then replace its candidate after a successful review.

## Acceptance criteria

The milestone shows the blocking component and keeps the other two verdicts. The replacement needs its own fresh checks.

## Evidence to retain

Component manifests, candidate revisions and milestone status.
