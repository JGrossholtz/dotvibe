---
schema_version: 1
id: DV-212
title: Select a context per visit and role
kind: task
type: feature
parent: DV-034
depends_on:
- DV-208
target_version: VER-001
priority: P1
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
  work_branch: dotvibe/DV-212
  pull_request: null
specs:
- SPEC-CTX-001
requirements:
- REQ-CTX-001
- REQ-CTX-002
tests:
- MT-CTX-001
- MT-CTX-002
deliverable: 'Reproducible evidence: Role and decision table with opaque IDs redacted.'
agentic_tests:
- AG-212
spec_revisions:
  SPEC-CTX-001: 3
execution: implement
---

# Select a context per visit and role

Replay development, test failure, fix, review and a second ticket with identical profile settings.

## Acceptance criteria

A compatible fix reuses development. Tests create no agent session. Review is fresh and the second ticket inherits no conversation.

## Evidence to retain

Role and decision table with opaque IDs redacted.
