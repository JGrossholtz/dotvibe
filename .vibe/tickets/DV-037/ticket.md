---
schema_version: 1
id: DV-037
title: Capture reusable advice and propose new experts
kind: task
type: feature
parent: null
depends_on:
- DV-256
- DV-257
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
- REQ-EXP-004
tests:
- MT-EXP-003
deliverable: Reviewed knowledge notes and profile proposals
agentic_tests:
- AG-037
spec_revisions:
  SPEC-EXP-001: 1
execution: investigate
---

# Capture reusable advice and propose new experts

Turn repeated investigations into concise reviewed guidance and propose an expert when the expected benefit warrants maintenance.

## Acceptance criteria

Reject an automatic suggestion without activating anything. Approve a note, then change its source revision and see the stale status.
