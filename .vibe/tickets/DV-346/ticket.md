---
schema_version: 1
id: DV-346
title: Recover a rejected architecture overview without restarting discovery
kind: task
type: bug
parent: null
depends_on:
- DV-345
target_version: VER-001
priority: P1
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
  work_branch: dotvibe/DV-346
  pull_request: null
specs:
- SPEC-WS-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-WS-001: 1
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-WS-004
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-WS-003
- MT-TRC-003
- AT-05
- AT-01
deliverable: Recover a rejected architecture overview without restarting discovery.
agentic_tests:
- AG-346
execution: implement
---

# Recover a rejected architecture overview without restarting discovery

The first full-worktree run paused after one model response. The generic error hid which check failed. The rejected text was discarded, so its exact contents are unknown.

## Acceptance criteria

Use typed requirements and give a specific safe diagnostic. Resume the failed phase on the original checkout after an explicit user action. Keep validated reports and reject missing evidence.

## Functional check

Simulate an invalid report, reopen the worker, resume and browse the linked result. Verify the branch and model call counts.

See [AG-346](../../tests/agentic/AG-346.yaml) and [ADR-37](../../docs/arch/adr-37-agent-workspaces.md).
