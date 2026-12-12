---
schema_version: 1
id: DV-008
title: Find the right component reviewers
kind: task
type: feature
parent: null
depends_on:
- DV-233
- DV-234
- DV-235
- DV-236
- DV-251
- DV-252
target_version: VER-002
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-008
tests:
- MT-ROAD-008
deliverable: Component ownership map and review suggestions
agentic_tests:
- AG-008
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Find the right component reviewers

Associate people with blocks and interfaces, including backup contacts. Suggest both sides of a changed contract for review.

## Acceptance criteria

Change an API used by two blocks. Display the producer and consumer contacts, show a backup and record the selected reviewer.
