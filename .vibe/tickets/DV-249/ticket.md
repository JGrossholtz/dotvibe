---
schema_version: 1
id: DV-249
title: Enforce the final integration gate
kind: task
type: feature
parent: DV-101
depends_on:
- DV-247
- DV-224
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
  work_branch: dotvibe/DV-249
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-GH-02
- DV-NFR-05
tests:
- AT-10
- AT-11
- MT-LOT-041
deliverable: 'Reproducible evidence: Actor, decision digest, tested SHA and local target diff.'
agentic_tests:
- AG-249
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Enforce the final integration gate

Request integration of a failed fixture, then a passing but unreviewed one. Ask the designated human to review the exact passing SHA and retry in the sandbox.

## Acceptance criteria

Both invalid attempts are rejected. Only the authorized current candidate can integrate once. No production ref changes.

## Evidence to retain

Actor, decision digest, tested SHA and local target diff.
