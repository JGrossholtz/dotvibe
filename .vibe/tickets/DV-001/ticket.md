---
schema_version: 1
id: DV-001
title: Triage incoming requests
kind: task
type: feature
parent: null
depends_on:
- DV-004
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-001
tests:
- MT-ROAD-001
deliverable: Intake queue with a decision log and duplicate links
agentic_tests:
- AG-001
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Triage incoming requests

Preserve the original report when accepting, deferring, rejecting, requesting details, or linking a duplicate. Allow development only after intake.

## Acceptance criteria

Submit the same issue twice. Link both reports, ask a follow-up question and accept one ticket. Exactly one task can start.
