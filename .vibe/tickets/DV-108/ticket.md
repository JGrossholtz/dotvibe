---
schema_version: 1
id: DV-108
title: Review proposed changes to project settings
kind: task
type: feature
parent: null
depends_on:
- DV-252
- DV-216
- DV-225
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
- SPEC-DV-001
requirements:
- DV-AGT-05
- DV-UI-02
tests:
- AT-08
- AT-12
- MT-LOT-048
deliverable: Reviewed configuration diff
agentic_tests:
- AG-108
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Review proposed changes to project settings

Ask a configuration agent to propose a workflow or profile change. Show the proposed changes, affected tickets and migration choices.

## Acceptance criteria

Reject an unauthorized edit. Accept a validated proposal and keep existing tickets on their approved workflow unless explicitly migrated.
