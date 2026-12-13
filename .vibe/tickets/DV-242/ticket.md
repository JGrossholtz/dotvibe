---
schema_version: 1
id: DV-242
title: Use stable US English keys and machine IDs
kind: task
type: documentation
parent: DV-027
depends_on: []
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
  work_branch: dotvibe/DV-242
  pull_request: null
specs:
- SPEC-I18N-001
requirements:
- REQ-I18N-001
- REQ-I18N-003
tests:
- MT-I18N-001
- MT-I18N-003
deliverable: 'Reproducible evidence: Catalog entries and exported record diff.'
agentic_tests:
- AG-242
spec_revisions:
  SPEC-I18N-001: 1
execution: implement
---

# Use stable US English keys and machine IDs

Switch to an unavailable locale, render singular and plural counts and export a workflow containing a technical ID.

## Acceptance criteria

US English is the fallback. Counts are grammatical. Identifiers, CLI keys and stored statuses stay identical.

## Evidence to retain

Catalog entries and exported record diff.
