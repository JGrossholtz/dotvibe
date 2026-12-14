---
schema_version: 1
id: DV-310
title: Label the technical impact stage Architecture
kind: task
type: feature
parent: null
depends_on:
- DV-307
target_version: VER-001
priority: P0
stage: dev
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-310
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-UI-01
tests:
- AT-12
deliverable: Show Architecture wherever the viewer names the technical impact stage.
agentic_tests:
- AG-310
execution: implement
---

# Label the technical impact stage Architecture

Show Architecture wherever the viewer names the technical impact stage.

The stable route key design and pinned workflow revisions remain valid for older tickets and evidence.

## Acceptance criteria

Kanban, stage configuration, ticket headings, and the approval action display Architecture without moving existing tickets between stages.

## Functional check

- Open the technical impact lane and the ticket heading. Verify the Architecture label.
- Review the draft and verify Approve & commit Architecture. Confirm the stored stage ID and history are still valid.

Retain evidence as specified by [AG-310](../../tests/agentic/AG-310.yaml).
