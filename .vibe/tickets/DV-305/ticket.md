---
schema_version: 1
id: DV-305
title: Place pending agent permissions above the chat composer
kind: task
type: feature
parent: null
depends_on:
- DV-299
- DV-304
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
  work_branch: dotvibe/DV-305
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-UI-01
tests:
- AT-12
deliverable: Show pending agent access and the action to resolve it immediately above the chat.
agentic_tests:
- AG-305
execution: implement
---

# Place pending agent permissions above the chat composer

Show pending agent access and the action to resolve it immediately above the chat.

Continue using the existing project and discussion authorization flows. Keep written chat drafts and internal notes available under the ordinary data rules.

## Acceptance criteria

The request appears beside the relevant composer, the provider receives no input until authorized, and the same ticket resumes when the owner returns.

## Functional check

- Start specification on an unsigned ticket. Verify the permission request immediately precedes the chat controls.
- Use the existing project access action and return to the ticket. Verify the permission request clears when the discussion starts and that the chat continues.

Retain evidence as specified by [AG-305](../../tests/agentic/AG-305.yaml).
