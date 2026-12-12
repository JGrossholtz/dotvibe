---
schema_version: 1
id: DV-221
title: Authorize an isolated local run
kind: task
type: feature
parent: DV-030
depends_on:
- DV-208
- DV-215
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
  work_branch: dotvibe/DV-221
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-WRK-02
- DV-NFR-02
- DV-NFR-04
tests:
- AT-09
- AT-11
deliverable: 'Reproducible evidence: Eligibility reasons, worktree identity and redaction check.'
agentic_tests:
- AG-221
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Authorize an isolated local run

Give a stage a missing capability, an unreviewed script and a synthetic secret marker in a private settings file. Then authorize a benign eligible run.

## Acceptance criteria

Unapproved work stays blocked. Authorized work runs only in its assigned tree. The marker is absent from shared records and logs.

## Evidence to retain

Eligibility reasons, worktree identity and redaction check.
