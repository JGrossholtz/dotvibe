---
schema_version: 1
id: DV-026
title: Try a change in a manual worktree
kind: epic
type: prototype
parent: null
depends_on: []
target_version: VER-001
priority: P0
stage: backlog
status: planned
assignees: []
selected_worker: null
workflow: prototype
workflow_revision: prototype@1
source:
  repository: dotvibe
  remote: null
  target_branch: main
  work_branch: null
  pull_request: null
specs:
- SPEC-PROTO-001
- SPEC-PLAN-001
requirements:
- REQ-PROTO-001
- REQ-PROTO-002
- REQ-PLAN-006
- REQ-PROTO-003
- REQ-PROTO-005
- REQ-PROTO-004
- REQ-PROTO-006
tests:
- MT-PROTO-001
- MT-PROTO-002
- MT-PROTO-003
- MT-PROTO-004
- MT-PROTO-005
- MT-PROTO-006
- MT-PLAN-002
deliverable: Prototype workflow, worktree controls and a decision record
children:
- DV-200
- DV-201
- DV-202
- DV-203
- DV-204
- DV-205
agentic_tests:
- AG-200
- AG-201
- AG-202
- AG-203
- AG-204
- AG-205
spec_revisions:
  SPEC-PROTO-001: 2
  SPEC-PLAN-001: 2
execution: track
---

# Try a change in a manual worktree

Start an experiment from a ticket, preserve useful observations, then abandon it or prepare selected work for integration.

## Acceptance criteria

Reopen an abandoned experiment with uncommitted changes. Propose a spec without merging. Reject an outdated candidate. Run the required checks before integrating the reviewed selection.

## Experiment

Run the isolated demo first. Keep its sample repository, results and branch names separate from project acceptance. A selective integration into a project branch is still pending.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
