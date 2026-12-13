---
schema_version: 1
id: DV-205
title: Switch a running task to manual experimentation
kind: task
type: feature
parent: DV-026
depends_on:
- DV-201
- DV-225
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
  work_branch: dotvibe/DV-205
  pull_request: null
specs:
- SPEC-PROTO-001
requirements:
- REQ-PROTO-001
- REQ-PROTO-003
tests:
- MT-PROTO-001
- MT-PROTO-002
- MT-PROTO-003
- MT-PROTO-006
deliverable: 'Reproducible evidence: Migration preview and before and after workflow revisions.'
agentic_tests:
- AG-205
spec_revisions:
  SPEC-PROTO-001: 2
execution: implement
---

# Switch a running task to manual experimentation

Ask to convert a running feature, decline migration once, then stop the writer and confirm. Return to the original workflow.

## Acceptance criteria

The first attempt leaves the active run unchanged. The accepted migration preserves ticket ID, type, history, attachments and prior workflow. Required checks reopen.

## Evidence to retain

Migration preview and before and after workflow revisions.
