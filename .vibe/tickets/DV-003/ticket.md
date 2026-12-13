---
schema_version: 1
id: DV-003
title: Collect pending decisions
kind: task
type: feature
parent: null
depends_on:
- DV-228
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
  work_branch: dotvibe/DV-003
  pull_request: null
specs:
- SPEC-ROAD-001
requirements:
- REQ-ROAD-003
tests:
- MT-ROAD-003
deliverable: Decision inbox with links to the original ticket thread
agentic_tests:
- AG-003
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Collect pending decisions

Show questions, reviews and evidence nearing expiration together. Include the responsible person, priority, deadline and a link to the current revision.

## Acceptance criteria

Answer one blocking question from the inbox. Only the matching visit resumes and the resolved question disappears after synchronization.
