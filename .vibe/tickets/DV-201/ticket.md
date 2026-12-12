---
schema_version: 1
id: DV-201
title: Prepare and reopen the prototype worktree
kind: task
type: feature
parent: DV-026
depends_on:
- DV-200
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
  work_branch: dotvibe/DV-201
  pull_request: null
specs:
- SPEC-PROTO-001
- SPEC-PLAN-001
requirements:
- REQ-PROTO-002
- REQ-PLAN-006
tests:
- MT-PROTO-001
- MT-PROTO-002
- MT-PLAN-002
deliverable: 'Reproducible evidence: Git worktree inventory, two content hashes and redacted path comparison.'
agentic_tests:
- AG-201
spec_revisions:
  SPEC-PROTO-001: 2
  SPEC-PLAN-001: 2
execution: implement
---

# Prepare and reopen the prototype worktree

Open a prototype twice, edit a tracked file, add a new file, restart and open again. Point the registry at a different ticket's checkout.

## Acceptance criteria

The original folder, branch, starting SHA and both edits survive. The foreign path is rejected without modifying either checkout.

## Evidence to retain

Git worktree inventory, two content hashes and redacted path comparison.
