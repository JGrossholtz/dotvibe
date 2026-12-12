---
schema_version: 1
id: DV-035
title: Keep context identity across worktrees
kind: epic
type: feature
parent: null
depends_on: []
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
- SPEC-WTC-001
requirements:
- REQ-WTC-001
- REQ-WTC-002
- REQ-WTC-003
tests:
- MT-WTC-001
- MT-WTC-002
- MT-WTC-003
deliverable: Context registry, ownership transfer and recovery checks
children:
- DV-229
- DV-230
agentic_tests:
- AG-229
- AG-230
spec_revisions:
  SPEC-WTC-001: 1
execution: track
---

# Keep context identity across worktrees

Give every logical conversation a stable ID and every worktree a worker-local registration. Resolve a native session only against a verified binding.

## Acceptance criteria

Resume a compatible fix. Recreate the checkout at the same path or move to another worker. Recover the same logical ticket from a verified checkpoint in a fresh session. Pause if unsaved changes are missing.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
