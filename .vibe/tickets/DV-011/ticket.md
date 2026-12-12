---
schema_version: 1
id: DV-011
title: Compare committed and delivered scope
kind: epic
type: feature
parent: null
depends_on: []
target_version: VER-003
priority: P2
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
- REQ-ROAD-011
tests:
- MT-ROAD-011
deliverable: Immutable scope baseline and comparison view
children:
- DV-274
- DV-275
agentic_tests:
- AG-274
- AG-275
spec_revisions:
  SPEC-ROAD-001: 2
execution: track
---

# Compare committed and delivered scope

Capture the ticket set and requirement revisions at commitment. Compare this baseline with the current plan and the eventual release manifest.

## Acceptance criteria

Start with twelve tickets, move two out and add three. Show ten retained, two deferred and three added, with changed requirements highlighted.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
