---
schema_version: 1
id: DV-247
title: Bind human review and checks to the candidate
kind: task
type: feature
parent: DV-101
depends_on:
- DV-246
- DV-239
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
  work_branch: dotvibe/DV-247
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-GH-01
- DV-GH-02
tests:
- AT-10
- MT-LOT-041
deliverable: 'Reproducible evidence: Old and new SHA, check provenance and merge eligibility.'
agentic_tests:
- AG-247
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Bind human review and checks to the candidate

Simulate incoming review and check events, then append a commit and replay the old success event.

## Acceptance criteria

The prior decision is linked to its SHA. Old success cannot unlock the new candidate. Required protections remain active.

## Evidence to retain

Old and new SHA, check provenance and merge eligibility.
