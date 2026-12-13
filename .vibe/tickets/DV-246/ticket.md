---
schema_version: 1
id: DV-246
title: Create the correct branch and draft PR once
kind: task
type: feature
parent: DV-101
depends_on:
- DV-201
- DV-209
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
  work_branch: dotvibe/DV-246
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-TKT-04
- DV-TKT-06
tests:
- AT-03
- MT-LOT-041
deliverable: 'Reproducible evidence: Ref ancestry, task links and PR count.'
agentic_tests:
- AG-246
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Create the correct branch and draft PR once

In a disposable remote fixture start a standard task on a nondefault branch. Add a meaningful diff and retry after losing an acknowledgment.

## Acceptance criteria

One worktree and one draft PR target the selected remote branch. A retry finds existing resources. An empty diff creates no PR.

## Evidence to retain

Ref ancestry, task links and PR count.
