---
schema_version: 1
id: DV-228
title: Correct a reply and recover an interrupted discussion
kind: task
type: feature
parent: DV-039
depends_on:
- DV-227
- DV-213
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
  work_branch: dotvibe/DV-228
  pull_request: null
specs:
- SPEC-CHAT-001
requirements:
- REQ-CHAT-005
- REQ-CHAT-001
- REQ-CHAT-004
tests:
- MT-CHAT-001
- MT-CHAT-004
- MT-CHAT-005
deliverable: 'Reproducible evidence: Linked correction, checkpoint, draft diff and gate status.'
agentic_tests:
- AG-228
spec_revisions:
  SPEC-CHAT-001: 1
execution: implement
---

# Correct a reply and recover an interrupted discussion

Amend the first answer while another question is pending. Restart with the native session unavailable and request a revised draft.

## Acceptance criteria

The original answer remains visible, the open question survives and the replacement context uses the corrected decision. No code change or human approval is inferred.

## Evidence to retain

Linked correction, checkpoint, draft diff and gate status.
