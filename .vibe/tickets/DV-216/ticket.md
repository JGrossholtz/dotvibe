---
schema_version: 1
id: DV-216
title: Version session policies and migrate a ticket
kind: task
type: feature
parent: DV-029
depends_on:
- DV-215
- DV-212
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
  work_branch: dotvibe/DV-216
  pull_request: null
specs:
- SPEC-AGP-001
- SPEC-DV-001
requirements:
- REQ-AGP-003
- REQ-AGP-004
- DV-FLOW-06
tests:
- AT-06
- MT-AGP-003
- MT-AGP-004
deliverable: 'Reproducible evidence: Policy diff, pinned revisions and migration record.'
agentic_tests:
- AG-216
spec_revisions:
  SPEC-AGP-001: 2
  SPEC-DV-001: 5
execution: implement
---

# Version session policies and migrate a ticket

Reuse one profile across two stages, change one session policy and publish a new draft while a ticket is active.

## Acceptance criteria

The existing ticket retains its revision. An explicit migration lists affected visits, invalidates stale decisions and preserves old history.

## Evidence to retain

Policy diff, pinned revisions and migration record.
