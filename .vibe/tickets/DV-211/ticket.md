---
schema_version: 1
id: DV-211
title: Inspect attachments without executing active content
kind: task
type: feature
parent: DV-107
depends_on:
- DV-210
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
  work_branch: dotvibe/DV-211
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-TKT-03
- DV-NFR-06
tests:
- AT-04
- AT-13
- MT-LOT-047
deliverable: 'Reproducible evidence: Attachment metadata, hash comparison and rejection log.'
agentic_tests:
- AG-211
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Inspect attachments without executing active content

Add TXT, PDF, PNG and MP4 fixtures. Substitute a mismatched digest and an oversized file. Attempt preview of an inert unsupported type.

## Acceptance criteria

Allowed files reopen against the right message. Invalid files are blocked with reasons. No external application or upload starts automatically.

## Evidence to retain

Attachment metadata, hash comparison and rejection log.
