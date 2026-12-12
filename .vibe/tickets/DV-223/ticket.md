---
schema_version: 1
id: DV-223
title: Support the same runner contract in Claude Code
kind: task
type: feature
parent: DV-030
depends_on:
- DV-222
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
requirements:
- DV-AGT-01
- DV-AGT-02
tests:
- AT-07
deliverable: 'Reproducible evidence: Runner capabilities, normalized events and rejection reason.'
agentic_tests:
- AG-223
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Support the same runner contract in Claude Code

Repeat the read-only request with Claude Code, interrupt a turn, then request resume with unsupported options.

## Acceptance criteria

Provider-specific settings are validated. Cancellation is visible and unsupported resume is diagnosed without silently switching providers.

## Evidence to retain

Runner capabilities, normalized events and rejection reason.
