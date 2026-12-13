---
schema_version: 1
id: DV-213
title: Recover from a missing provider session
kind: task
type: feature
parent: DV-034
depends_on:
- DV-212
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
  work_branch: dotvibe/DV-213
  pull_request: null
specs:
- SPEC-CTX-001
requirements:
- REQ-CTX-003
tests:
- MT-CTX-003
deliverable: 'Reproducible evidence: Checkpoint revision and side effect count.'
agentic_tests:
- AG-213
spec_revisions:
  SPEC-CTX-001: 3
execution: implement
---

# Recover from a missing provider session

Stop between a recorded side effect and acknowledgment, lose the session handle and resume from a checkpoint.

## Acceptance criteria

The worker reconciles the recorded action before retry. A fresh session receives current facts and the action occurs once.

## Evidence to retain

Checkpoint revision and side effect count.
