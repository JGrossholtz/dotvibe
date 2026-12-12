---
schema_version: 1
id: DV-210
title: Persist the attributed ticket thread
kind: task
type: feature
parent: DV-107
depends_on:
- DV-209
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
  work_branch: dotvibe/DV-210
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-TKT-02
tests:
- AT-04
- MT-LOT-047
deliverable: 'Reproducible evidence: Redacted message records and timeline.'
agentic_tests:
- AG-210
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Persist the attributed ticket thread

Post a human request, an agent note and a human correction. Reopen offline and inspect source records.

## Acceptance criteria

Stable message IDs, authors, timestamp order and correction links survive. The initial text remains readable.

## Evidence to retain

Redacted message records and timeline.
