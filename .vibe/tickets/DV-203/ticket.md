---
schema_version: 1
id: DV-203
title: Turn observations into a spec proposal
kind: task
type: feature
parent: DV-026
depends_on:
- DV-201
- DV-235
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
  work_branch: dotvibe/DV-203
  pull_request: null
specs:
- SPEC-PROTO-001
requirements:
- REQ-PROTO-004
tests:
- MT-PROTO-003
deliverable: 'Reproducible evidence: Proposal IDs, document diff and unchanged target SHA.'
agentic_tests:
- AG-203
spec_revisions:
  SPEC-PROTO-001: 2
execution: implement
---

# Turn observations into a spec proposal

Record two findings, propose a child spec for one and reject the proposal. Repeat and request review.

## Acceptance criteria

The diff identifies the source prototype and distinguishes observation from proposed behavior. Code and approved baseline remain unchanged while pending.

## Evidence to retain

Proposal IDs, document diff and unchanged target SHA.
