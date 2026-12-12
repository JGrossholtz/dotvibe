---
schema_version: 1
id: DV-202
title: Stop, reopen and abandon experiments safely
kind: task
type: feature
parent: DV-026
depends_on:
- DV-201
target_version: VER-001
priority: P0
stage: spec
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-202
  pull_request: null
specs:
- SPEC-PROTO-001
requirements:
- REQ-PROTO-003
- REQ-PROTO-005
tests:
- MT-PROTO-002
- MT-PROTO-003
- MT-PROTO-004
- MT-PROTO-005
deliverable: 'Reproducible evidence: Status including ignored files, retained file digests and ticket timeline.'
agentic_tests:
- AG-202
spec_revisions:
  SPEC-PROTO-001: 2
execution: implement
---

# Stop, reopen and abandon experiments safely

Enter a manual terminal, dirty a tracked file and create ignored and untracked files. Attempt automated work, abandon, request cleanup and reopen.

## Acceptance criteria

Concurrent automation and unsafe removal are blocked. The same ticket, files and closure reason survive. No delivery or dependency is satisfied.

## Evidence to retain

Status including ignored files, retained file digests and ticket timeline.
