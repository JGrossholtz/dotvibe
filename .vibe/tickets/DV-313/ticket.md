---
schema_version: 1
id: DV-313
title: Accept uppercase child references in analyst epic plans
kind: task
type: feature
parent: null
depends_on:
- DV-306
- DV-312
target_version: VER-001
priority: P0
stage: dev
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-313
  pull_request: null
specs:
- SPEC-PLAN-001
spec_revisions:
  SPEC-PLAN-001: 2
requirements:
- REQ-PLAN-002
- REQ-PLAN-003
- REQ-PLAN-004
tests:
- MT-PLAN-001
deliverable: Show a valid analyst epic proposal when its child references contain uppercase letters, and
  preserve its dependency links on approval.
agentic_tests:
- AG-313
execution: implement
---

# Accept uppercase child references in analyst epic plans

Show a valid analyst epic proposal when its child references contain uppercase letters, and preserve its dependency links on approval.

The installed analyst returned four valid child proposals twice. A lowercase-only draft rule rejected the reference keys before review. Use the same identifier grammar for child keys and their references.

## Acceptance criteria

Mixed-case proposal keys are accepted and mapped to stable ticket IDs. Unknown or ambiguous references still fail without creating children. Retry reaches the reviewable proposal without needing a new ticket.

## Functional check

- Start the broad Spec request and check that all child proposals appear.
- Retry a failed version where applicable and verify that the same ticket receives the proposal.
- In the fixture, approve and verify the referenced child ID and rejection of an ambiguous or cyclic plan.

Retain evidence as specified by [AG-313](../../tests/agentic/AG-313.yaml).
