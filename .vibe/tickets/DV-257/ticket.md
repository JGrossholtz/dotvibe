---
schema_version: 1
id: DV-257
title: Ask an isolated expert for a verifiable answer
kind: task
type: feature
parent: DV-036
depends_on:
- DV-256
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
- SPEC-EXP-001
requirements:
- REQ-EXP-002
- REQ-EXP-003
tests:
- MT-EXP-002
deliverable: 'Reproducible evidence: Question ID, cited digest, limit decision and caller diff.'
agentic_tests:
- AG-257
spec_revisions:
  SPEC-EXP-001: 1
execution: implement
---

# Ask an isolated expert for a verifiable answer

Include an uncommitted diff in a bounded consultation, request a nested consultation and change the diff before reuse.

## Acceptance criteria

The expert cites the permitted snapshot and cannot write. Recursion is bounded. An answer for outdated content is identified as stale.

## Evidence to retain

Question ID, cited digest, limit decision and caller diff.
