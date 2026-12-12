---
schema_version: 1
id: DV-016
title: Notify people about actionable changes
kind: task
type: feature
parent: null
depends_on:
- DV-003
- DV-253
- DV-254
- DV-255
target_version: VER-002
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-016
tests:
- MT-ROAD-016
deliverable: Subscriptions and decision reminders
agentic_tests:
- AG-016
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Notify people about actionable changes

Allow subscriptions to a ticket, version or block. Group related events and suppress duplicates after synchronization.

## Acceptance criteria

Receive a single notification for a review request. Resolve it on another worker. Verify the next digest excludes that request.
