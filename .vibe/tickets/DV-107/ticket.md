---
schema_version: 1
id: DV-107
title: Create and follow tickets on a local board
kind: epic
type: feature
parent: null
depends_on: []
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
- SPEC-DV-001
requirements:
- DV-TKT-01
- DV-TKT-06
- DV-UI-01
- DV-TKT-02
- DV-TKT-03
- DV-NFR-06
- DV-UI-02
- DV-NFR-07
tests:
- AT-03
- AT-04
- AT-12
- AT-13
- MT-LOT-047
- MT-LOT-048
deliverable: Kanban with ticket details and attachments
children:
- DV-209
- DV-210
- DV-211
- DV-244
agentic_tests:
- AG-209
- AG-210
- AG-211
- AG-244
spec_revisions:
  SPEC-DV-001: 5
execution: track
---

# Create and follow tickets on a local board

Create a ticket with a type, priority, release, branch and assignee. Open its thread, attach text, a document, an image and a video. Show the pending action on the card.

## Acceptance criteria

Reload the board, locate the ticket, open the same revision and verify attribution, attachment links and the current stage on Windows, macOS and Linux.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
