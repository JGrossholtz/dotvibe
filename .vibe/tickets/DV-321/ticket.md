---
schema_version: 1
id: DV-321
title: Use Git history to find requirements in current code
kind: task
type: feature
parent: null
depends_on:
- DV-320
target_version: VER-001
priority: P1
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
  work_branch: dotvibe/DV-321
  pull_request: null
specs:
- SPEC-TRC-001
- SPEC-DV-001
requirements:
- REQ-TRC-002
- DV-SDD-01
tests:
- UT-TRC-001
- AT-05
deliverable: Optional history evidence during project discovery.
agentic_tests:
- AG-321
spec_revisions:
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Use Git history to find requirements in current code

## Acceptance criteria

- Let the owner include Git evidence during input review. Inspect reachable local history for the selected revisions and distinguish unavailable information from a clean result.
- Group related changes in twos or threes when useful. Verify individual behaviors against current source and assertions. Never infer a marker count from the number of commits.
- Keep an auditable local mapping to full commit IDs. Exclude historical text, identities and omitted paths from additional provider input. Keep the existing file-only mode and preserve the choice on resume.
