---
schema_version: 1
id: DV-306
title: Let the Spec analyst propose an epic and backlog children
kind: task
type: feature
parent: null
depends_on:
- DV-209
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
  work_branch: dotvibe/DV-306
  pull_request: null
specs:
- SPEC-PLAN-001
spec_revisions:
  SPEC-PLAN-001: 2
requirements:
- REQ-PLAN-002
- REQ-PLAN-003
- REQ-PLAN-004
tests:
- MT-PLAN-001
deliverable: The default analyst proposes a single specification for limited work and editable backlog
  tickets for a larger request.
agentic_tests:
- AG-306
execution: implement
---

# Let the Spec analyst propose an epic and backlog children

The default analyst proposes a single specification for limited work and editable backlog tickets for a larger request.

This increment links to DV-219. Preserve the parent ID, state, and original work while converting its kind. Only the local owner may confirm the exact current plan.

## Acceptance criteria

A large request grants no write permission by itself. Approval creates one epic and linked children atomically. The epic leaves the Kanban and children are labeled and searchable. Limited requests retain normal specification approval.

## Functional check

- Start a limited request and verify its ordinary specification proposal.
- Review a multi-ticket proposal. Change a target version and reject stale input, then confirm and replay the approval.
- Reload the board and search for the epic name. Verify the children, ID, inherited Git target, original history and Git refs.

Retain evidence as specified by [AG-306](../../tests/agentic/AG-306.yaml).
