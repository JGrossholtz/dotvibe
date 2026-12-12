---
schema_version: 1
id: DV-038
title: Consult an expert on a different worker
kind: task
type: feature
parent: null
depends_on:
- DV-256
- DV-257
- DV-253
- DV-254
- DV-255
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
- SPEC-EXP-001
requirements:
- REQ-EXP-005
tests:
- MT-EXP-004
deliverable: Cross-worker consultation adapter and recovery rules
agentic_tests:
- AG-038
spec_revisions:
  SPEC-EXP-001: 1
execution: investigate
---

# Consult an expert on a different worker

Route a bounded question across eligible workers and model providers using authorized revision references.

## Acceptance criteria

Test two distinct runners, an offline worker and a disallowed transfer. No branch-only answer, native handle or duplicate reply is accepted.
