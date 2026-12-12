---
schema_version: 1
id: DV-255
title: Expose remote evidence availability safely
kind: task
type: feature
parent: DV-100
depends_on:
- DV-253
- DV-241
target_version: VER-002
priority: P0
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
- REQ-ART-006
tests:
- MT-ART-002
- MT-ART-004
deliverable: 'Reproducible evidence: Access states, expiration and tracked file list.'
agentic_tests:
- AG-255
spec_revisions:
  SPEC-ART-001: 2
execution: implement
---

# Expose remote evidence availability safely

Open worker A evidence from B with no sharing, then with permitted temporary access. Expire the fixture and retry.

## Acceptance criteria

Local-only metadata is readable without a dead file path. Authorized access ends at expiry. No binaries enter Git.

## Evidence to retain

Access states, expiration and tracked file list.
