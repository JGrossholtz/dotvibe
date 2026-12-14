---
schema_version: 1
id: DV-308
title: Start the stage discussion automatically after project authorization
kind: task
type: feature
parent: null
depends_on:
- DV-299
- DV-305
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
  work_branch: dotvibe/DV-308
  pull_request: null
specs:
- SPEC-AGP-001
spec_revisions:
  SPEC-AGP-001: 2
requirements:
- REQ-AGP-002
tests:
- MT-AGP-002
deliverable: Start the Print Studio analyst as soon as the ticket enters Spec with project access and
  resume automatically after the necessary grant.
agentic_tests:
- AG-308
execution: implement
---

# Start the stage discussion automatically after project authorization

Start the Print Studio analyst as soon as the ticket enters Spec with project access and resume automatically after the necessary grant.

The existing approval scopes remain required. A disconnected provider, revoked access, or explicit stop must retain the existing safe pause.

## Acceptance criteria

The user sees the analyst's first message after starting Spec without a second Start discussion button. A ticket without provider consent shows the permission control and sends no input before approval.

## Functional check

- Start Spec with project access enabled and observe exactly one first turn.
- Start another ticket without a grant. Authorize from Agents, return, and observe exactly one first turn without another button.
- Repeat the first interaction in offline practice.

Retain evidence as specified by [AG-308](../../tests/agentic/AG-308.yaml).
