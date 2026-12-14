---
schema_version: 1
id: DV-307
title: Put the workflow stage next to the ticket type
kind: task
type: feature
parent: null
depends_on:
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
  work_branch: dotvibe/DV-307
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-UI-01
tests:
- AT-12
deliverable: Show the step count and stage immediately after the ticket type. Show the assigned agent
  and current status together above the chat.
agentic_tests:
- AG-307
execution: implement
---

# Put the workflow stage next to the ticket type

Show the step count and stage immediately after the ticket type. Show the assigned agent and current status together above the chat.

Keep both the stage and the status discoverable at small widths and retain access to agent details.

## Acceptance criteria

The ticket heading contains the stage. The agent strip identifies the agent and status and retains keyboard access to details.

## Functional check

- Open a Spec ticket and verify the stage follows the type in the heading.
- Check the agent name and status above the chat at desktop and mobile widths.

Retain evidence as specified by [AG-307](../../tests/agentic/AG-307.yaml).
