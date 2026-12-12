---
schema_version: 1
id: DV-268
title: Evaluate editable voice input
kind: task
type: feature
parent: DV-104
depends_on:
- DV-228
target_version: VER-004
priority: P3
stage: backlog
status: exploratory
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
- DV-AGT-07
tests:
- AT-14
- MT-LOT-044
deliverable: 'Reproducible evidence: Adapter version, edit comparison and posted message count.'
agentic_tests:
- AG-268
spec_revisions:
  SPEC-DV-001: 5
execution: investigate
---

# Evaluate editable voice input

Use consented sample speech with a technical term, correct the transcript, cancel once and try with microphone permission denied.

## Acceptance criteria

Only an explicit send creates a message. The corrected term survives. Keyboard input remains available. Record unsupported environments.

## Evidence to retain

Adapter version, edit comparison and posted message count.
