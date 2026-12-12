---
schema_version: 1
id: DV-101
title: Review a change against a Git target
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
- SPEC-DV-001
requirements:
- DV-TKT-04
- DV-TKT-06
- DV-GH-01
- DV-GH-02
- DV-GH-03
- DV-GH-04
- DV-NFR-05
tests:
- AT-03
- AT-10
- AT-11
- MT-LOT-041
- MT-LOT-040
deliverable: Target branch selection, draft PR and reviewed integration
children:
- DV-246
- DV-247
- DV-248
- DV-249
agentic_tests:
- AG-246
- AG-247
- AG-248
- AG-249
spec_revisions:
  SPEC-DV-001: 5
execution: track
---

# Review a change against a Git target

Choose a base branch, create a worktree and open a linked draft PR when there is a useful diff. Support local review without a remote.

## Acceptance criteria

Change the candidate after approval. Require new checks and a human decision before merge. Exercise partial integration of linked code and knowledge PRs.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
