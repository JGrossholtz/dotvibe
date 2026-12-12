---
schema_version: 1
id: DV-243
title: Track the source revision of a translation
kind: task
type: documentation
parent: DV-027
depends_on:
- DV-242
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
- REQ-I18N-002
tests:
- MT-I18N-002
deliverable: 'Reproducible evidence: Revision pair and stale indicator.'
agentic_tests:
- AG-243
spec_revisions:
  SPEC-I18N-001: 1
execution: implement
---

# Track the source revision of a translation

Add a sample translated page in a fixture and update its US English source.

## Acceptance criteria

The translation is marked outdated. The source remains available and the translated text is never silently approved.

## Evidence to retain

Revision pair and stale indicator.
