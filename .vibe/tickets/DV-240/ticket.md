---
schema_version: 1
id: DV-240
title: Collect and inspect evidence outside Git
kind: task
type: feature
parent: DV-031
depends_on:
- DV-239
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
- SPEC-ART-001
requirements:
- REQ-ART-001
- REQ-ART-002
- REQ-ART-003
tests:
- MT-ART-001
- MT-ART-002
- MT-ART-004
deliverable: 'Reproducible evidence: Artifact manifest, preview position and tracked file list.'
agentic_tests:
- AG-240
spec_revisions:
  SPEC-ART-001: 2
execution: implement
---

# Collect and inspect evidence outside Git

Fail a test emitting a PNG, log and video. Open a review at second 12, remove the disposable checkout and inspect the evidence again.

## Acceptance criteria

Evidence persists in the dedicated store with matching hashes. Only metadata and time references appear in shared history.

## Evidence to retain

Artifact manifest, preview position and tracked file list.
