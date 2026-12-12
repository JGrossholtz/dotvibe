---
schema_version: 1
id: DV-200
title: Create a prototype ticket without side effects
kind: task
type: feature
parent: DV-026
depends_on: []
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
  work_branch: dotvibe/DV-200
  pull_request: null
specs:
- SPEC-PROTO-001
requirements:
- REQ-PROTO-001
tests:
- MT-PROTO-001
- MT-PROTO-006
deliverable: 'Reproducible evidence: Ticket record and branch, worktree and runner counts before and after reload.'
agentic_tests:
- AG-200
spec_revisions:
  SPEC-PROTO-001: 2
execution: implement
---

# Create a prototype ticket without side effects

Implement persistent prototype creation and reload. Use a disposable repository with main and trial branches. Choose trial, omit the release and reopen by ID. DV-201 owns workspace creation.

## Acceptance criteria

One task persists the selected repository, trial branch, null target version and prototype@1. Reload resolves the same ID. Before Open folder the branch and worktree sets are unchanged and there are zero agent and PR requests.

## Evidence to retain

Ticket record and branch, worktree and runner counts before and after reload.
