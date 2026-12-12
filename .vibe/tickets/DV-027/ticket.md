---
schema_version: 1
id: DV-027
title: Make US English the source locale
kind: epic
type: documentation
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
- SPEC-I18N-001
requirements:
- REQ-I18N-001
- REQ-I18N-003
- REQ-I18N-002
tests:
- MT-I18N-001
- MT-I18N-002
- MT-I18N-003
deliverable: English catalog, source documents and localization tests
children:
- DV-242
- DV-243
agentic_tests:
- AG-242
- AG-243
spec_revisions:
  SPEC-I18N-001: 1
execution: track
---

# Make US English the source locale

Write the product, help, default prompts and project documentation in US English. Extract UI messages and define how a future translation follows a revision.

## Acceptance criteria

Validate the source catalog. Use a test locale to exercise fallback and stale translations. Keep user text, IDs and API output intact across locale changes.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
