---
schema_version: 1
id: DV-225
title: Hand a ticket to an interactive CLI session
kind: task
type: feature
parent: DV-030
depends_on:
- DV-222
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
  work_branch: dotvibe/DV-225
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-AGT-03
- DV-AGT-04
- DV-UI-03
tests:
- AT-08
- AT-12
deliverable: 'Reproducible evidence: Ownership timeline and matching message IDs.'
agentic_tests:
- AG-225
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Hand a ticket to an interactive CLI session

Open a ticket from a native session while automation holds its tree. Pause automation, take over, post a note, release and resume.

## Acceptance criteria

No overlapping writer runs. CLI and viewer show the same note and ownership. Returning control preserves the stage history.

## Evidence to retain

Ownership timeline and matching message IDs.
