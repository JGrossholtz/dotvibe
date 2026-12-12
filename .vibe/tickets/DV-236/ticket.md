---
schema_version: 1
id: DV-236
title: Detect incomplete technical documentation
kind: task
type: feature
parent: DV-033
depends_on:
- DV-234
- DV-235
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
- SPEC-ARC-001
requirements:
- REQ-ARC-004
- REQ-ARC-005
tests:
- MT-ARC-002
deliverable: 'Reproducible evidence: Before and after report and proposed patch.'
agentic_tests:
- AG-236
spec_revisions:
  SPEC-ARC-001: 2
execution: implement
---

# Detect incomplete technical documentation

Remove a description and a contract endpoint from a fixture, run the report and propose repairs.

## Acceptance criteria

Both exact omissions are listed. A proposed correction stays separate until reviewed. Restoring both clears the findings.

## Evidence to retain

Before and after report and proposed patch.
